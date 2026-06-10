import { FetchWithRetryError, fetchWithRetry } from "@/lib/utils/fetchWithRetry";

type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type DiagnosisChatConfig = {
  apiKey: string;
  baseUrl: string;
  model: string;
  requestUrl: string;
  label: "primary" | "secondary";
};

type DiagnosisChatResult = {
  ok: boolean;
  status: number;
  responseText: string;
  model: string;
  route: "primary" | "secondary";
  fallbackUsed: boolean;
};

const CIRCUIT_FAILURE_THRESHOLD = 3;
const CIRCUIT_OPEN_MS = 3 * 60 * 1000;

let consecutivePrimaryFailures = 0;
let circuitOpenUntil = 0;

export async function callDiagnosisChatCompletion({
  messages,
  logPrefix = "[Diagnosis Chat]",
  timeoutMs = 35000,
  retries = 2
}: {
  messages: ChatMessage[];
  logPrefix?: string;
  timeoutMs?: number;
  retries?: number;
}): Promise<DiagnosisChatResult> {
  const primaryConfig = buildPrimaryConfig();
  const secondaryConfig = buildSecondaryConfig(primaryConfig);
  const shouldSkipPrimary = isCircuitOpen() && Boolean(secondaryConfig);

  console.info(`${logPrefix} primaryModel=`, primaryConfig.model);
  console.info(`${logPrefix} primaryBaseUrl=`, primaryConfig.baseUrl);
  console.info(`${logPrefix} secondaryModel=`, secondaryConfig?.model || "not_configured");
  console.info(`${logPrefix} secondaryBaseUrl=`, secondaryConfig?.baseUrl || "not_configured");
  console.info(`${logPrefix} circuitOpen=`, isCircuitOpen());

  if (shouldSkipPrimary && secondaryConfig) {
    console.info(`${logPrefix} primarySkipped=`, true);
    console.info(`${logPrefix} fallbackReason=`, "primary_circuit_open");
    const secondary = await requestChat(secondaryConfig, messages, logPrefix, retries, timeoutMs);
    return { ...secondary, model: secondaryConfig.model, route: "secondary", fallbackUsed: true };
  }

  try {
    const primary = await requestChat(primaryConfig, messages, logPrefix, retries, timeoutMs);
    console.info(`${logPrefix} primaryStatus=`, primary.status);

    if (primary.ok) {
      recordPrimarySuccess();
      return { ...primary, model: primaryConfig.model, route: "primary", fallbackUsed: false };
    }

    if (secondaryConfig && shouldSwitchForStatus(primary.status, primary.responseText)) {
      const reason = `${primary.status} ${sanitizeLogText(primary.responseText).slice(0, 160)}`;
      recordPrimaryFailure(reason);
      console.info(`${logPrefix} fallbackTriggered=`, true);
      console.info(`${logPrefix} fallbackReason=`, reason);
      const secondary = await requestChat(secondaryConfig, messages, logPrefix, retries, timeoutMs);
      return { ...secondary, model: secondaryConfig.model, route: "secondary", fallbackUsed: true };
    }

    return { ...primary, model: primaryConfig.model, route: "primary", fallbackUsed: false };
  } catch (error) {
    const reason = getFailureReason(error);
    console.info(`${logPrefix} primaryFailedReason=`, reason);

    if (secondaryConfig && shouldSwitchForError(error)) {
      recordPrimaryFailure(reason);
      console.info(`${logPrefix} fallbackTriggered=`, true);
      console.info(`${logPrefix} fallbackReason=`, reason);
      const secondary = await requestChat(secondaryConfig, messages, logPrefix, retries, timeoutMs);
      return { ...secondary, model: secondaryConfig.model, route: "secondary", fallbackUsed: true };
    }

    throw error;
  }
}

function buildPrimaryConfig(): DiagnosisChatConfig {
  const apiKey = process.env.DIAG_PRIMARY_API_KEY?.trim() || process.env.BESTOPENAPI_API_KEY;
  const baseUrl = process.env.DIAG_PRIMARY_BASE_URL?.trim() || process.env.BESTOPENAPI_BASE_URL;
  const model = process.env.DIAG_PRIMARY_MODEL?.trim() || process.env.BESTOPENAPI_MODEL || "deepseek-v3.2";

  if (!apiKey) throw new Error("缺少 DIAG_PRIMARY_API_KEY 或 BESTOPENAPI_API_KEY。");
  if (!baseUrl) throw new Error("缺少 DIAG_PRIMARY_BASE_URL 或 BESTOPENAPI_BASE_URL。");

  return {
    apiKey,
    baseUrl,
    model,
    requestUrl: buildChatCompletionsUrl(baseUrl),
    label: "primary"
  };
}

function buildSecondaryConfig(primaryConfig: DiagnosisChatConfig): DiagnosisChatConfig | null {
  const model = process.env.DIAG_SECONDARY_MODEL?.trim() || process.env.DIAGNOSIS_FALLBACK_MODEL?.trim();
  if (!model) return null;

  const baseUrl =
    process.env.DIAG_SECONDARY_BASE_URL?.trim() ||
    process.env.DIAGNOSIS_FALLBACK_BASE_URL?.trim() ||
    primaryConfig.baseUrl;
  const apiKey =
    process.env.DIAG_SECONDARY_API_KEY?.trim() ||
    process.env.DIAGNOSIS_FALLBACK_API_KEY?.trim() ||
    primaryConfig.apiKey;

  return {
    apiKey,
    baseUrl,
    model,
    requestUrl: buildChatCompletionsUrl(baseUrl),
    label: "secondary"
  };
}

async function requestChat(
  config: DiagnosisChatConfig,
  messages: ChatMessage[],
  logPrefix: string,
  retries: number,
  timeoutMs: number
) {
  const response = await fetchWithRetry(config.requestUrl, {
    method: "POST",
    timeoutMs,
    retries,
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ model: config.model, messages }),
    onAttemptStart: (log) => {
      console.info(`${logPrefix} ${config.label} attempt ${log.attempt}/${log.maxAttempts} start`);
      console.info(`${logPrefix} ${config.label} request url:`, log.finalUrl);
      console.info(`${logPrefix} ${config.label} model:`, config.model);
    },
    onAttempt: (log) => {
      console.info(`${logPrefix} ${config.label} attempt ${log.attempt}/${log.maxAttempts} durationMs:`, log.durationMs);
      console.info(`${logPrefix} ${config.label} status:`, log.status || "none");
      console.info(`${logPrefix} ${config.label} errorType:`, log.errorType || "none");
      console.info(`${logPrefix} ${config.label} willRetry:`, log.willRetry ? "yes" : "no");
    }
  });

  return {
    ok: response.ok,
    status: response.status,
    responseText: await response.text()
  };
}

function buildChatCompletionsUrl(baseUrl: string) {
  const cleanBaseUrl = baseUrl.trim().replace(/\/+$/, "");
  if (/\/chat\/completions(?:\?.*)?$/i.test(cleanBaseUrl) || /\/chat\/completions\b/i.test(cleanBaseUrl)) return cleanBaseUrl;
  if (/\/v1$/i.test(cleanBaseUrl)) return `${cleanBaseUrl}/chat/completions`;
  return `${cleanBaseUrl}/v1/chat/completions`;
}

function shouldSwitchForStatus(status: number, responseText: string) {
  if (status === 502 || status === 503 || status === 504) return true;
  return /system disk overloaded|upstream unavailable|service unavailable|bad gateway|gateway timeout|connection reset/i.test(responseText);
}

function shouldSwitchForError(error: unknown) {
  if (error instanceof FetchWithRetryError) {
    return error.errorType === "network_fetch_failed" || error.errorType === "timeout_error";
  }

  const message = error instanceof Error ? error.message : String(error);
  return /fetch failed|network|timeout|aborted|connection reset|econnreset|upstream unavailable|system disk overloaded/i.test(message);
}

function getFailureReason(error: unknown) {
  if (error instanceof FetchWithRetryError) {
    return `${error.errorType}:${error.status || "no_status"}`;
  }

  return error instanceof Error ? error.message : String(error);
}

function isCircuitOpen() {
  return circuitOpenUntil > Date.now();
}

function recordPrimarySuccess() {
  consecutivePrimaryFailures = 0;
  circuitOpenUntil = 0;
}

function recordPrimaryFailure(reason: string) {
  consecutivePrimaryFailures += 1;

  if (consecutivePrimaryFailures >= CIRCUIT_FAILURE_THRESHOLD) {
    circuitOpenUntil = Date.now() + CIRCUIT_OPEN_MS;
    console.warn("[Diagnosis Chat] primaryCircuitOpened=", true);
    console.warn("[Diagnosis Chat] primaryCircuitReason=", reason);
    console.warn("[Diagnosis Chat] primaryCircuitOpenUntil=", new Date(circuitOpenUntil).toISOString());
  }
}

function sanitizeLogText(text: string) {
  return text
    .replace(/sk-[A-Za-z0-9_-]+/g, "sk-***")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer ***");
}
