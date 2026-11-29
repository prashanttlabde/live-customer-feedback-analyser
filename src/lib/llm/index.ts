import { GroqProvider } from "./groq";
import type { LlmProvider } from "./types";

export * from "./types";
export { Limiter } from "./limiter";
export { withRetry } from "./retry";

function envNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  const n = raw ? Number.parseInt(raw, 10) : Number.NaN;
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Provider selected by LLM_PROVIDER. Only Groq is implemented; add providers here. */
export function createLlmProvider(): LlmProvider {
  const provider = process.env.LLM_PROVIDER ?? "groq";
  if (provider !== "groq")
    throw new Error(`Unsupported LLM_PROVIDER "${provider}"`);
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error("GROQ_API_KEY is not set");
  return new GroqProvider(key);
}

export function limiterConfigFromEnv() {
  return {
    requestsPerMinute: envNumber("LLM_MAX_REQUESTS_PER_MINUTE", 20),
    tokensPerMinute: envNumber("LLM_MAX_TOKENS_PER_MINUTE", 7000),
    concurrency: envNumber("LLM_MAX_CONCURRENCY", 1),
  };
}

export function requireModel(
  name: "LLM_MODEL_CLASSIFY" | "LLM_MODEL_SYNTH",
): string {
  const model = process.env[name];
  if (!model) throw new Error(`${name} is not set`);
  return model;
}
