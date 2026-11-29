import type { Db } from "@/db/client";
import { apiUsage } from "@/db/schema";
import { Limiter } from "./limiter";
import { withRetry } from "./retry";
import type { LlmProvider, LlmRequest, LlmResponse } from "./types";

/** Rough token estimate used only for throttling; real usage is logged after each call. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3);
}

export class LlmRunner {
  constructor(
    private readonly provider: LlmProvider,
    private readonly limiter: Limiter,
    private readonly db: Db,
    private readonly purpose: string,
    private readonly maxAttempts = 5,
  ) {}

  async run(request: LlmRequest): Promise<LlmResponse> {
    const estimate =
      estimateTokens(request.system + request.user) +
      request.maxCompletionTokens;
    const slot = await this.limiter.acquire(estimate);
    try {
      const response = await withRetry(() => this.provider.complete(request), {
        maxAttempts: this.maxAttempts,
        baseDelayMs: 2000,
      });
      slot.release(response.promptTokens + response.completionTokens);
      await this.log(
        request.model,
        "ok",
        response.promptTokens,
        response.completionTokens,
      );
      return response;
    } catch (error) {
      slot.release(0);
      await this.log(
        request.model,
        error instanceof Error ? error.name : "error",
        0,
        0,
      );
      throw error;
    }
  }

  /** Usage logging must never abort a run: a failed insert is reported and skipped. */
  private async log(
    model: string,
    status: string,
    promptTokens: number,
    completionTokens: number,
  ) {
    try {
      await this.db.insert(apiUsage).values({
        purpose: this.purpose,
        model,
        status,
        promptTokens,
        completionTokens,
      });
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "api_usage_log_failed",
          message: String(error).slice(0, 200),
        }),
      );
    }
  }
}
