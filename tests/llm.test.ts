import { describe, expect, it, vi } from "vitest";
import { GroqProvider, isDailyLimit, parseRetryHint } from "@/lib/llm/groq";
import { Limiter, type Clock } from "@/lib/llm/limiter";
import { withRetry } from "@/lib/llm/retry";
import {
  FatalLlmError,
  QuotaExhaustedError,
  TransientLlmError,
} from "@/lib/llm/types";

function fakeClock(): Clock & { time: number; sleeps: number[] } {
  const c = {
    time: 0,
    sleeps: [] as number[],
    now() {
      return c.time;
    },
    async sleep(ms: number) {
      c.sleeps.push(ms);
      c.time += ms;
    },
  };
  return c;
}

const request = {
  model: "m",
  system: "s",
  user: "u",
  schemaName: "x",
  jsonSchema: { type: "object" },
  maxCompletionTokens: 10,
};

const jsonResponse = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) => new Response(JSON.stringify(body), { status, headers });

describe("rate-limit hints", () => {
  it("parses retry hints", () => {
    expect(parseRetryHint("Please try again in 7m12.5s.")).toBe(432_500);
    expect(parseRetryHint("Please try again in 1h2m3s")).toBe(3_723_000);
    expect(parseRetryHint("Please try again in 850ms")).toBe(850);
    expect(parseRetryHint("no hint here")).toBeNull();
  });

  it("detects daily limits", () => {
    expect(
      isDailyLimit("Rate limit reached on tokens per day (TPD): Limit 200000"),
    ).toBe(true);
    expect(isDailyLimit("Rate limit reached on tokens per minute (TPM)")).toBe(
      false,
    );
  });
});

describe("GroqProvider error mapping", () => {
  it("maps a per-minute 429 to a transient error with the retry hint", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(429, {
        error: {
          message: "limit on tokens per minute (TPM). Please try again in 2.5s",
        },
      }),
    );
    const p = new GroqProvider("k", fetchImpl as unknown as typeof fetch);
    await expect(p.complete(request)).rejects.toMatchObject({
      name: "TransientLlmError",
      retryAfterMs: 2500,
    });
  });

  it("maps a daily 429 to QuotaExhaustedError with a resume time", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(429, {
        error: {
          message: "limit on tokens per day (TPD). Please try again in 2h",
        },
      }),
    );
    const p = new GroqProvider("k", fetchImpl as unknown as typeof fetch);
    const error = await p.complete(request).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(QuotaExhaustedError);
    expect((error as QuotaExhaustedError).resumeAt).toBeInstanceOf(Date);
  });

  it("maps 400 to fatal and 503 to transient", async () => {
    const p400 = new GroqProvider("k", (async () =>
      jsonResponse(400, { error: "bad" })) as unknown as typeof fetch);
    await expect(p400.complete(request)).rejects.toBeInstanceOf(FatalLlmError);
    const p503 = new GroqProvider("k", (async () =>
      jsonResponse(503, { error: "down" })) as unknown as typeof fetch);
    await expect(p503.complete(request)).rejects.toBeInstanceOf(
      TransientLlmError,
    );
  });

  it("returns content and usage on success", async () => {
    const p = new GroqProvider("k", (async () =>
      jsonResponse(200, {
        choices: [{ message: { content: '{"a":1}' } }],
        usage: { prompt_tokens: 5, completion_tokens: 7 },
      })) as unknown as typeof fetch);
    expect(await p.complete(request)).toEqual({
      content: '{"a":1}',
      promptTokens: 5,
      completionTokens: 7,
    });
  });
});

describe("withRetry", () => {
  it("backs off on transient errors, honours retry hints, then succeeds", async () => {
    const clock = fakeClock();
    let calls = 0;
    const result = await withRetry(
      async () => {
        calls += 1;
        if (calls < 3) throw new TransientLlmError("slow down", 4000);
        return "ok";
      },
      { maxAttempts: 5, baseDelayMs: 100, clock },
    );
    expect(result).toBe("ok");
    expect(calls).toBe(3);
    expect(clock.sleeps.every((ms) => ms >= 4000)).toBe(true);
  });

  it("does not retry daily-quota or fatal errors", async () => {
    const clock = fakeClock();
    const quota = vi.fn(async () => {
      throw new QuotaExhaustedError("daily", null);
    });
    await expect(
      withRetry(quota, { maxAttempts: 5, baseDelayMs: 10, clock }),
    ).rejects.toBeInstanceOf(QuotaExhaustedError);
    expect(quota).toHaveBeenCalledTimes(1);
  });

  it("gives up after maxAttempts", async () => {
    const clock = fakeClock();
    const fn = vi.fn(async () => {
      throw new TransientLlmError("x", null);
    });
    await expect(
      withRetry(fn, { maxAttempts: 3, baseDelayMs: 1, clock }),
    ).rejects.toBeInstanceOf(TransientLlmError);
    expect(fn).toHaveBeenCalledTimes(3);
  });
});

describe("Limiter", () => {
  it("waits when the per-minute token budget would be exceeded", async () => {
    const clock = fakeClock();
    const limiter = new Limiter(
      { requestsPerMinute: 100, tokensPerMinute: 1000, concurrency: 5 },
      clock,
    );
    (await limiter.acquire(800)).release(800);
    const before = clock.time;
    (await limiter.acquire(800)).release(800);
    expect(clock.time - before).toBeGreaterThanOrEqual(59_000);
  });

  it("enforces requests per minute", async () => {
    const clock = fakeClock();
    const limiter = new Limiter(
      { requestsPerMinute: 2, tokensPerMinute: 100000, concurrency: 5 },
      clock,
    );
    (await limiter.acquire(1)).release(1);
    (await limiter.acquire(1)).release(1);
    const before = clock.time;
    (await limiter.acquire(1)).release(1);
    expect(clock.time - before).toBeGreaterThanOrEqual(59_000);
  });
});

describe("output_parse_failed", () => {
  it("is treated as a retryable error, not a fatal one", async () => {
    const p = new GroqProvider("k", (async () =>
      jsonResponse(400, {
        error: {
          code: "output_parse_failed",
          message: "Parsing failed",
          failed_generation: "...",
        },
      })) as unknown as typeof fetch);
    await expect(p.complete(request)).rejects.toBeInstanceOf(TransientLlmError);
  });
});
