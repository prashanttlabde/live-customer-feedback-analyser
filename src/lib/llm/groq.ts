import { z } from "zod";
import {
  FatalLlmError,
  QuotaExhaustedError,
  TransientLlmError,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
} from "./types";

const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";

const successSchema = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string().nullable() }) }))
    .min(1),
  usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }),
});

/** Parses Groq's "Please try again in 1h2m3.5s" hint into milliseconds. */
export function parseRetryHint(message: string): number | null {
  const match = message.match(
    /try again in\s+([\d.]+(?:ms|h|m|s)(?:[\d.]+(?:ms|h|m|s))*)/i,
  );
  if (!match) return null;
  const unitMs: Record<string, number> = {
    h: 3_600_000,
    m: 60_000,
    s: 1000,
    ms: 1,
  };
  let ms = 0;
  for (const [, value, unit] of match[1].matchAll(/([\d.]+)(ms|h|m|s)/gi)) {
    ms += Number.parseFloat(value) * unitMs[unit.toLowerCase()];
  }
  return ms > 0 ? Math.ceil(ms) : null;
}

export function isDailyLimit(message: string): boolean {
  return /per day|\(TPD\)|\(RPD\)/i.test(message);
}

export class GroqProvider implements LlmProvider {
  constructor(
    private readonly apiKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async complete(request: LlmRequest): Promise<LlmResponse> {
    let res: Response;
    try {
      res = await this.fetchImpl(ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: request.model,
          messages: [
            { role: "system", content: request.system },
            { role: "user", content: request.user },
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: request.schemaName,
              strict: true,
              schema: request.jsonSchema,
            },
          },
          reasoning_effort: "low",
          max_completion_tokens: request.maxCompletionTokens,
          temperature: 0,
        }),
      });
    } catch (error) {
      throw new TransientLlmError(`Network error: ${String(error)}`, null);
    }

    if (res.ok) {
      const parsed = successSchema.parse(await res.json());
      return {
        content: parsed.choices[0].message.content ?? "",
        promptTokens: parsed.usage.prompt_tokens,
        completionTokens: parsed.usage.completion_tokens,
      };
    }

    const bodyText = await res.text();
    const message = bodyText.slice(0, 400);
    if (res.status === 429) {
      const headerSeconds = Number.parseFloat(
        res.headers.get("retry-after") ?? "",
      );
      const hintMs = Number.isFinite(headerSeconds)
        ? headerSeconds * 1000
        : parseRetryHint(message);
      if (isDailyLimit(message)) {
        throw new QuotaExhaustedError(
          message,
          hintMs ? new Date(Date.now() + hintMs) : null,
        );
      }
      throw new TransientLlmError(message, hintMs);
    }
    if (
      res.status === 400 &&
      /output_parse_failed|failed_generation/i.test(bodyText)
    ) {
      // The model produced unparsable output; a retry usually succeeds.
      throw new TransientLlmError("Model output could not be parsed", null);
    }
    if (res.status >= 500)
      throw new TransientLlmError(`HTTP ${res.status}: ${message}`, null);
    throw new FatalLlmError(`HTTP ${res.status}: ${message}`);
  }
}
