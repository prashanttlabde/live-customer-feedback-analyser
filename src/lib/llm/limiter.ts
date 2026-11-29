export type LimiterConfig = {
  requestsPerMinute: number;
  tokensPerMinute: number;
  concurrency: number;
};

export type Clock = { now(): number; sleep(ms: number): Promise<void> };

export const realClock: Clock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

type Entry = { at: number; tokens: number };

/** Sliding one-minute window on requests and tokens, plus a concurrency cap. */
export class Limiter {
  private window: Entry[] = [];
  private active = 0;

  constructor(
    private readonly config: LimiterConfig,
    private readonly clock: Clock = realClock,
  ) {}

  private prune(now: number): void {
    this.window = this.window.filter((e) => now - e.at < 60_000);
  }

  /** Waits until a request estimated at `estimatedTokens` fits, then reserves it. */
  async acquire(
    estimatedTokens: number,
  ): Promise<{ release(actualTokens: number): void }> {
    for (;;) {
      const now = this.clock.now();
      this.prune(now);
      const used = this.window.reduce((sum, e) => sum + e.tokens, 0);
      const fitsRequests = this.window.length < this.config.requestsPerMinute;
      const fitsTokens =
        used + estimatedTokens <= this.config.tokensPerMinute ||
        this.window.length === 0;
      if (this.active < this.config.concurrency && fitsRequests && fitsTokens) {
        const entry: Entry = { at: now, tokens: estimatedTokens };
        this.window.push(entry);
        this.active += 1;
        return {
          release: (actualTokens: number) => {
            entry.tokens = actualTokens;
            this.active -= 1;
          },
        };
      }
      const oldest = this.window[0];
      const wait = oldest
        ? Math.max(250, 60_000 - (now - oldest.at) + 50)
        : 250;
      await this.clock.sleep(Math.min(wait, 5_000));
    }
  }
}
