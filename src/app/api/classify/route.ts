import { z } from "zod";
import { getDb } from "@/db/client";
import { createLlmProvider, requireModel } from "@/lib/llm";
import { QuotaExhaustedError, TransientLlmError } from "@/lib/llm/types";
import {
  checkLimits,
  clientIp,
  envInt,
  hashIp,
  pgCounterStore,
  recordTokens,
} from "@/lib/ratelimit";
import { serverErrorCode } from "@/lib/server-error";
import { TimeoutError, withTimeout } from "@/lib/with-timeout";
import {
  classifySandboxText,
  MAX_SANDBOX_CHARS,
} from "@/pipeline/sandbox-classify";

export const maxDuration = 60;

const bodySchema = z.object({
  text: z.string().trim().min(1).max(MAX_SANDBOX_CHARS),
});
const busy = () =>
  Response.json(
    {
      error: "busy",
      message: "The free AI quota is busy right now. Please try again later.",
    },
    { status: 503 },
  );

/**
 * Viewer-safe POST: classifies pasted text and stores nothing.
 * It writes only to rate_limits (per-IP counters and the daily token cap).
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      {
        error: `Send JSON {"text": "..."} with 1 to ${MAX_SANDBOX_CHARS} characters.`,
      },
      { status: 400 },
    );
  }
  const store = pgCounterStore(getDb());
  const decision = await checkLimits(store, {
    endpoint: "classify",
    ipHash: hashIp(clientIp(request)),
    perHour: envInt("RATE_LIMIT_CLASSIFY_PER_HOUR", 15),
    dailyTokenCap: envInt("LLM_DAILY_TOKEN_CAP", 40000),
  });
  if (!decision.allowed) {
    return decision.reason === "daily_cap"
      ? busy()
      : Response.json(
          {
            error: "rate_limited",
            message: "Too many requests this hour. Try again later.",
          },
          { status: 429 },
        );
  }
  try {
    const result = await withTimeout(
      classifySandboxText(
        createLlmProvider(),
        requireModel("LLM_MODEL_CLASSIFY"),
        parsed.data.text,
      ),
      45_000,
    );
    await recordTokens(store, result.tokens);
    if (!result.ok) {
      console.error(
        JSON.stringify({
          event: "classify_invalid_output",
          detail: result.detail,
        }),
      );
      return Response.json(
        {
          error: "invalid_output",
          message: "The model returned an unusable answer. Please retry.",
        },
        { status: 502 },
      );
    }
    return Response.json({
      classification: result.classification,
      firedThemes: result.firedThemes,
      note: result.scrubbed
        ? "Personal details were masked before analysis. Nothing was saved."
        : "Nothing was saved.",
    });
  } catch (error) {
    if (
      error instanceof QuotaExhaustedError ||
      error instanceof TransientLlmError
    )
      return busy();
    if (error instanceof TimeoutError) {
      return Response.json(
        { error: "timeout", message: "That took too long. Please try again." },
        { status: 504 },
      );
    }
    console.error(
      JSON.stringify({
        event: "classify_error",
        message: String(error).slice(0, 200),
      }),
    );
    return Response.json(
      {
        error: "server_error",
        message: "Something went wrong.",
        code: serverErrorCode(error),
      },
      { status: 500 },
    );
  }
}
