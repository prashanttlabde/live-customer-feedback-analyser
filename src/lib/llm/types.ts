export type LlmRequest = {
  model: string;
  system: string;
  user: string;
  schemaName: string;
  /** JSON Schema object used for strict structured output. */
  jsonSchema: Record<string, unknown>;
  maxCompletionTokens: number;
};

export type LlmResponse = {
  content: string;
  promptTokens: number;
  completionTokens: number;
};

export interface LlmProvider {
  complete(request: LlmRequest): Promise<LlmResponse>;
}

/** The provider's daily quota is used up: stop, record progress, resume after `resumeAt`. */
export class QuotaExhaustedError extends Error {
  constructor(
    message: string,
    readonly resumeAt: Date | null,
  ) {
    super(message);
    this.name = "QuotaExhaustedError";
  }
}

/** A retryable failure (per-minute limit, 5xx, network). `retryAfterMs` comes from the provider when known. */
export class TransientLlmError extends Error {
  constructor(
    message: string,
    readonly retryAfterMs: number | null,
  ) {
    super(message);
    this.name = "TransientLlmError";
  }
}

/** A non-retryable failure (bad request, auth). */
export class FatalLlmError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FatalLlmError";
  }
}
