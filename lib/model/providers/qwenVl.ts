type QwenVlInput = {
  imageDataUrl: string;
  systemPrompt: string;
  userPrompt: string;
  startedAt?: number;
};

export type QwenVlResult = {
  success: boolean;
  text: string;
  provider: "qwen-vl";
  model?: string;
  fallbackUsed: boolean;
  fallbackReason: string;
  durationMs: number;
  qwenVlDurationMs: number;
  primaryDurationMs: number;
  fallbackDurationMs: number;
  errorType?: string;
};

type ChatCompletionResponse = {
  choices?: Array<{
    message?: { content?: unknown };
    text?: unknown;
  }>;
};

type QwenRequestResult = {
  success: boolean;
  text: string;
  errorType: string;
  durationMs: number;
};

const FALLBACK_DIAGRAM_TEXT = "图形信息较复杂，建议结合原图查看。";
const TOTAL_BUDGET_MS = 25000;
const PRIMARY_TIMEOUT_MS = 12000;
const FALLBACK_TIMEOUT_MS = 13000;
const MAX_OUTPUT_TOKENS = 500;

export async function understandDiagramImageWithQwenVl(input: QwenVlInput): Promise<QwenVlResult> {
  const startedAt = input.startedAt || Date.now();
  const qwenStartedAt = Date.now();
  const apiKey = process.env.DASHSCOPE_API_KEY?.trim();
  const baseUrl = process.env.QWEN_VL_BASE_URL?.trim() || "https://dashscope.aliyuncs.com/compatible-mode/v1";
  const primaryModel = process.env.QWEN_VL_MODEL?.trim() || "qwen3-vl-flash";
  const fallbackModel = process.env.QWEN_VL_FALLBACK_MODEL?.trim() || "qwen3-vl-plus";

  console.info("[Qwen VL] primaryModel:", primaryModel);
  console.info("[Qwen VL] fallbackModel:", fallbackModel || "not configured");
  console.info("[Qwen VL] totalBudgetMs:", TOTAL_BUDGET_MS);
  console.info("[Qwen VL] maxOutputTokens:", MAX_OUTPUT_TOKENS);

  if (!apiKey) {
    console.info("[Qwen VL] final fallback: missing_env");
    return buildFallbackResult({
      startedAt,
      qwenStartedAt,
      model: primaryModel,
      fallbackUsed: false,
      fallbackReason: "missing_env",
      errorType: "missing_env",
      primaryDurationMs: 0,
      fallbackDurationMs: 0
    });
  }

  const primaryTimeoutMs = getRemainingTimeout(qwenStartedAt, PRIMARY_TIMEOUT_MS);
  const primary = primaryTimeoutMs > 0
    ? await requestQwenVl({ ...input, apiKey, baseUrl, model: primaryModel, timeoutMs: primaryTimeoutMs })
    : buildBudgetExhaustedRequestResult();

  const primaryUncertain = primary.success && isUncertainDiagramText(primary.text);
  const primaryErrorType = primaryUncertain ? "complex_uncertain" : primary.errorType;

  console.info("[Qwen VL] primaryDurationMs:", primary.durationMs);
  console.info("[Qwen VL] primaryResult:", primary.success && !primaryUncertain ? "success" : primaryErrorType || "empty_content");

  if (primary.success && primary.text.trim() && !primaryUncertain) {
    return {
      success: true,
      text: primary.text,
      provider: "qwen-vl",
      model: primaryModel,
      fallbackUsed: false,
      fallbackReason: "none",
      durationMs: Date.now() - startedAt,
      qwenVlDurationMs: Date.now() - qwenStartedAt,
      primaryDurationMs: primary.durationMs,
      fallbackDurationMs: 0
    };
  }

  const canUseFallback =
    Boolean(fallbackModel && fallbackModel !== primaryModel) &&
    shouldUseFallback(primaryErrorType || "empty_content");

  if (canUseFallback) {
    const fallbackTimeoutMs = getRemainingTimeout(qwenStartedAt, FALLBACK_TIMEOUT_MS);

    if (fallbackTimeoutMs > 0) {
      console.info("[Qwen VL] fallbackAttempted: true");
      const fallback = await requestQwenVl({
        ...input,
        apiKey,
        baseUrl,
        model: fallbackModel,
        timeoutMs: fallbackTimeoutMs
      });
      const fallbackUncertain = fallback.success && isUncertainDiagramText(fallback.text);

      console.info("[Qwen VL] fallbackDurationMs:", fallback.durationMs);
      console.info("[Qwen VL] fallbackResult:", fallback.success && !fallbackUncertain ? "success" : fallback.errorType || "complex_uncertain");

      if (fallback.success && fallback.text.trim() && !fallbackUncertain) {
        return {
          success: true,
          text: fallback.text,
          provider: "qwen-vl",
          model: fallbackModel,
          fallbackUsed: true,
          fallbackReason: primaryErrorType || "primary_empty_content",
          durationMs: Date.now() - startedAt,
          qwenVlDurationMs: Date.now() - qwenStartedAt,
          primaryDurationMs: primary.durationMs,
          fallbackDurationMs: fallback.durationMs
        };
      }

      return buildFallbackResult({
        startedAt,
        qwenStartedAt,
        model: fallbackModel,
        fallbackUsed: true,
        fallbackReason: primaryErrorType || "primary_failed",
        errorType: fallbackUncertain ? "complex_uncertain" : fallback.errorType || "fallback_empty_content",
        primaryDurationMs: primary.durationMs,
        fallbackDurationMs: fallback.durationMs
      });
    }
  }

  console.info("[Qwen VL] fallbackAttempted: false");
  return buildFallbackResult({
    startedAt,
    qwenStartedAt,
    model: primaryModel,
    fallbackUsed: false,
    fallbackReason: primaryErrorType || "primary_failed",
    errorType: primaryErrorType || "primary_empty_content",
    primaryDurationMs: primary.durationMs,
    fallbackDurationMs: 0
  });
}

async function requestQwenVl(
  input: QwenVlInput & {
    apiKey: string;
    baseUrl: string;
    model: string;
    timeoutMs: number;
  }
): Promise<QwenRequestResult> {
  const requestStartedAt = Date.now();
  const requestUrl = buildChatCompletionsUrl(input.baseUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), input.timeoutMs);

  try {
    const response = await fetch(requestUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: input.model,
        temperature: 0.1,
        max_tokens: MAX_OUTPUT_TOKENS,
        messages: [
          { role: "system", content: input.systemPrompt },
          {
            role: "user",
            content: [
              { type: "text", text: input.userPrompt },
              { type: "image_url", image_url: { url: input.imageDataUrl } }
            ]
          }
        ]
      }),
      signal: controller.signal
    });

    const responseText = await response.text();
    const durationMs = Date.now() - requestStartedAt;
    console.info("[Qwen VL] upstream model:", input.model);
    console.info("[Qwen VL] upstream status:", response.status);
    console.info("[Qwen VL] upstream durationMs:", durationMs);
    console.info("[Qwen VL] upstream response text:", sanitizeLogText(responseText).slice(0, 600));

    if (!response.ok) {
      return {
        success: false,
        text: "",
        errorType: classifyUpstreamError(response.status, responseText),
        durationMs
      };
    }

    const text = normalizeDiagramText(extractAssistantContent(responseText));
    return {
      success: Boolean(text),
      text,
      errorType: text ? "" : "empty_content",
      durationMs
    };
  } catch (error) {
    const durationMs = Date.now() - requestStartedAt;
    const message = error instanceof Error ? error.message : String(error);
    const errorType = classifyNetworkError(error, message);
    console.error("[Qwen VL] request error:", sanitizeLogText(message));
    return { success: false, text: "", errorType, durationMs };
  } finally {
    clearTimeout(timeout);
  }
}

function buildFallbackResult(input: {
  startedAt: number;
  qwenStartedAt: number;
  model?: string;
  fallbackUsed: boolean;
  fallbackReason: string;
  errorType: string;
  primaryDurationMs: number;
  fallbackDurationMs: number;
}): QwenVlResult {
  const qwenVlDurationMs = Date.now() - input.qwenStartedAt;
  console.info("[Qwen VL] diagramTotalMs:", qwenVlDurationMs);

  return {
    success: true,
    text: FALLBACK_DIAGRAM_TEXT,
    provider: "qwen-vl",
    model: input.model,
    fallbackUsed: input.fallbackUsed,
    fallbackReason: input.fallbackReason,
    durationMs: Date.now() - input.startedAt,
    qwenVlDurationMs,
    primaryDurationMs: input.primaryDurationMs,
    fallbackDurationMs: input.fallbackDurationMs,
    errorType: input.errorType
  };
}

function getRemainingTimeout(startedAt: number, preferredTimeoutMs: number) {
  const remainingMs = TOTAL_BUDGET_MS - (Date.now() - startedAt);
  return Math.max(0, Math.min(preferredTimeoutMs, remainingMs));
}

function buildBudgetExhaustedRequestResult(): QwenRequestResult {
  return {
    success: false,
    text: "",
    errorType: "total_budget_exhausted",
    durationMs: 0
  };
}

function shouldUseFallback(errorType: string) {
  return [
    "rate_limited",
    "upstream_status_error",
    "timeout_error",
    "network_fetch_failed",
    "empty_content",
    "complex_uncertain"
  ].includes(errorType);
}

function isUncertainDiagramText(text: string) {
  const normalized = text.trim();
  if (!normalized) return true;
  return /图形信息较复杂|无法确定|无法辨认|看不清|不确定|建议结合原图/.test(normalized);
}

function buildChatCompletionsUrl(baseUrl: string) {
  const normalized = baseUrl.trim().replace(/\/+$/, "");
  if (/\/chat\/completions(?:\?.*)?$/i.test(normalized) || /\/chat\/completions\b/i.test(normalized)) return normalized;
  return `${normalized}/chat/completions`;
}

function extractAssistantContent(responseText: string) {
  try {
    const data = JSON.parse(responseText) as ChatCompletionResponse;
    const content = data.choices?.[0]?.message?.content;
    const text = data.choices?.[0]?.text;
    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
      return content.map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part && typeof part.text === "string") return part.text;
        return "";
      }).filter(Boolean).join("\n");
    }
    if (typeof text === "string") return text;
  } catch {
    return "";
  }

  return "";
}

function normalizeDiagramText(text: string) {
  return text
    .replace(/^```(?:json|txt|text|markdown)?/i, "")
    .replace(/```$/i, "")
    .trim();
}

function classifyUpstreamError(status: number, responseText: string) {
  const text = responseText.toLowerCase();
  if (status === 401 || status === 403) return "auth_error";
  if (/model not found|invalid model|model.*not exist|no such model|模型不存在|模型名/.test(text)) return "model_not_found";
  if (/unsupported.*image|image.*not support|invalid image_url|invalid image url/.test(text)) return "unsupported_image_input";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "upstream_status_error";
  return "request_error";
}

function classifyNetworkError(error: unknown, message: string) {
  if ((error instanceof Error && error.name === "AbortError") || /timeout|aborted/i.test(message)) return "timeout_error";
  if (/fetch failed|network|dns|tls|certificate|connection|econn|enotfound|etimedout/i.test(message)) return "network_fetch_failed";
  return "unknown_error";
}

function sanitizeLogText(text: string) {
  return text
    .replace(/sk-[A-Za-z0-9_-]+/g, "sk-***")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer ***")
    .replace(/dashscope_[A-Za-z0-9_-]+/gi, "dashscope_***");
}
