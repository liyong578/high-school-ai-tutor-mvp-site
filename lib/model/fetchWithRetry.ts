export type FetchWithRetryOptions = RequestInit & {
  retries?: number;
  retryDelayMs?: number;
  timeoutMs?: number;
};

export async function fetchWithRetry(input: string | URL | Request, options: FetchWithRetryOptions = {}) {
  const { retries = 1, retryDelayMs = 500, timeoutMs = 20000, ...requestOptions } = options;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      return await fetch(input, {
        ...requestOptions,
        signal: controller.signal
      });
    } catch (error) {
      lastError = error;

      if (attempt >= retries) {
        throw error;
      }

      await sleep(retryDelayMs);
    } finally {
      clearTimeout(timeout);
    }
  }

  throw lastError;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
