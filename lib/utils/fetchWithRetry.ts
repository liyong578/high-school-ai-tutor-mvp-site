export type FetchErrorType =
  | "network_fetch_failed"
  | "timeout_error"
  | "upstream_status_error"
  | "auth_error"
  | "unknown_error";

export type FetchAttemptStartLog = {
  attempt: number;
  maxAttempts: number;
  finalUrl: string;
};

export type FetchAttemptLog = {
  attempt: number;
  maxAttempts: number;
  finalUrl: string;
  durationMs: number;
  errorType?: FetchErrorType;
  errorMessage?: string;
  status?: number;
  willRetry: boolean;
  retryDelayMs: number;
};

export type FetchWithRetryOptions = RequestInit & {
  retries?: number;
  timeoutMs?: number;
  retryDelaysMs?: number[];
  retryDelayMs?: number;
  onAttemptStart?: (log: FetchAttemptStartLog) => void;
  onAttempt?: (log: FetchAttemptLog) => void;
};

export class FetchWithRetryError extends Error {
  errorType: FetchErrorType;
  status?: number;
  attempts: FetchAttemptLog[];

  constructor(message: string, errorType: FetchErrorType, attempts: FetchAttemptLog[], status?: number) {
    super(message);
    this.name = "FetchWithRetryError";
    this.errorType = errorType;
    this.status = status;
    this.attempts = attempts;
  }
}

const DEFAULT_RETRY_DELAYS = [800, 1500];

export async function fetchWithRetry(input: string | URL | Request, options: FetchWithRetryOptions = {}) {
  const {
    retries = 2,
    timeoutMs = 20000,
    retryDelaysMs,
    retryDelayMs,
    onAttemptStart,
    onAttempt,
    ...requestOptions
  } = options;
  const delays = retryDelaysMs || (typeof retryDelayMs === "number" ? [retryDelayMs, retryDelayMs] : DEFAULT_RETRY_DELAYS);
  const finalUrl = getFinalUrl(input);
  const maxAttempts = retries + 1;
  const attempts: FetchAttemptLog[] = [];
  let lastErrorMessage = "unknown error";
  let lastErrorType: FetchErrorType = "unknown_error";
  let lastStatus: number | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const startedAt = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    onAttemptStart?.({ attempt, maxAttempts, finalUrl });

    try {
      const response = await fetch(input, {
        ...requestOptions,
        signal: controller.signal
      });
      const durationMs = Date.now() - startedAt;
      const errorType = classifyStatus(response.status);
      const retryDelay = getRetryDelay(delays, attempt);
      const willRetry = Boolean(errorType && shouldRetryStatus(response.status) && attempt < maxAttempts);
      const log: FetchAttemptLog = {
        attempt,
        maxAttempts,
        finalUrl,
        durationMs,
        errorType: errorType || undefined,
        errorMessage: errorType ? `HTTP ${response.status}` : undefined,
        status: response.status,
        willRetry,
        retryDelayMs: willRetry ? retryDelay : 0
      };

      attempts.push(log);
      onAttempt?.(log);

      if (!errorType) {
        return response;
      }

      lastErrorType = errorType;
      lastErrorMessage = `HTTP ${response.status}`;
      lastStatus = response.status;

      if (!willRetry) {
        return response;
      }

      await sleep(retryDelay);
    } catch (error) {
      const durationMs = Date.now() - startedAt;
      const errorType = classifyFetchError(error);
      const errorMessage = error instanceof Error ? error.message : String(error);
      const retryDelay = getRetryDelay(delays, attempt);
      const willRetry = shouldRetryError(errorType) && attempt < maxAttempts;
      const log: FetchAttemptLog = {
        attempt,
        maxAttempts,
        finalUrl,
        durationMs,
        errorType,
        errorMessage,
        willRetry,
        retryDelayMs: willRetry ? retryDelay : 0
      };

      attempts.push(log);
      onAttempt?.(log);
      lastErrorType = errorType;
      lastErrorMessage = errorMessage;

      if (!willRetry) {
        throw new FetchWithRetryError(lastErrorMessage, lastErrorType, attempts, lastStatus);
      }

      await sleep(retryDelay);
    } finally {
      clearTimeout(timeout);
    }
  }

  throw new FetchWithRetryError(lastErrorMessage, lastErrorType, attempts, lastStatus);
}

export function classifyFetchError(error: unknown): FetchErrorType {
  if (error instanceof Error) {
    if (error.name === "AbortError" || /timeout|aborted/i.test(error.message)) {
      return "timeout_error";
    }

    if (/fetch failed|network|dns|tls|certificate|connection|econn|enotfound|etimedout/i.test(error.message)) {
      return "network_fetch_failed";
    }
  }

  return "unknown_error";
}

export function classifyStatus(status: number): FetchErrorType | null {
  if (status === 401 || status === 403) return "auth_error";
  if (status === 429 || status >= 500) return "upstream_status_error";
  return null;
}

function shouldRetryStatus(status: number) {
  if (status === 400 || status === 401 || status === 403 || status === 404) return false;
  return status === 429 || status >= 500;
}

function shouldRetryError(errorType: FetchErrorType) {
  return errorType === "network_fetch_failed" || errorType === "timeout_error" || errorType === "upstream_status_error";
}

function getFinalUrl(input: string | URL | Request) {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function getRetryDelay(delays: number[], attempt: number) {
  return delays[attempt - 1] ?? delays[delays.length - 1] ?? 0;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
