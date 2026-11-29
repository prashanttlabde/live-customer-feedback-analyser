import type { Clock } from "./limiter";
import { realClock } from "./limiter";
import { TransientLlmError } from "./types";

export type RetryOptions = {
  maxAttempts: number;
  baseDelayMs: number;
  clock?: Clock;
};

/** Retries transient failures with exponential backoff, honouring the provider's retry hint. */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  const clock = options.clock ?? realClock;
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      if (
        !(error instanceof TransientLlmError) ||
        attempt >= options.maxAttempts
      )
        throw error;
      const backoff = options.baseDelayMs * 2 ** (attempt - 1);
      const jitter = Math.random() * options.baseDelayMs;
      await clock.sleep(Math.max(error.retryAfterMs ?? 0, backoff) + jitter);
    }
  }
}
