const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Retries a database call a few times with backoff: Neon over HTTP occasionally drops a request. */
export async function withDbRetry<T>(
  fn: () => Promise<T>,
  attempts = 4,
  baseMs = 1500,
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      if (attempt >= attempts) throw error;
      await sleep(baseMs * 2 ** (attempt - 1));
    }
  }
}
