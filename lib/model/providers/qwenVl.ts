type QwenVlInput = {
  imageDataUrl: string;
  systemPrompt: string;
  userPrompt: string;
  startedAt?: number;
};

type QwenVlResult = {
  success: boolean;
  text: string;
  provider: "qwen-vl";
  model?: string;
  fallbackUsed: boolean;
  fallbackReason: string;
  durationMs: number;
  qwenVlDurationMs: number;
  errorType?: string;
};

type ChatCompletionResponse = {
  choices?: Array<{
    message?: { content?: unknown };
    text?: unknown;
  }>;
};

const FALLBACK_DIAGRAM_TEXT = "图形信息较复杂，建议结合原图查看。";

export async function understandDiagramImageWithQwenVl(input: QwenVlInput): Promise<QwenVlResult> {
  const startedAt = input.startedAt || Date.now();
  const qwenStartedAt = Date.now();
  const apiKey = process.env.DASHSCOPE_API_KEY?.trim();
  const baseUrl = process.env.QWEN_VL_BASE_URL?.trim() || "https://dashscope.aliyuncs.com/compatible-mode/v1";
  const primaryModel = process.env.QWEN_VL_MODEL?.trim() || "qwen3-vl-flash";
  const fallbackModel = process.env.QWEN_VL_FALLBACK_MODEL?.trim() || "qwen3-vl-plus";

  console.info("[Qwen VL] primaryModel:", primaryModel);
  console.info("[Qwen VL] fallbackModel:", fallbackModel || "not configured");
  console.info("[Qwen VL] baseUrl:", baseUrl);

  if (!apiKey) {
    console.info("[Qwen VL] final fallback: missing_env");
    return buildFallbackResult({
      startedAt,
      qwenStartedAt,
      model: primaryModel,
      fallbackUsed: false,
      fallbackReason: "missing_env",
      errorType: "missing_env"
    });
  }

  const primary = await requestQwenVl({ ...input, apiKey, baseUrl, model: primaryModel });
  if (primary.success && primary.text.trim()) {
    return {
      success: true,
      text: primary.text,
      provider: "qwen-vl",
      model: primaryModel,
      fallbackUsed: false,
      fallbackReason: "none",
      durationMs: Date.now() - startedAt,
      qwenVlDurationMs: Date.now() - qwenStartedAt
    };
  }

  console.info("[Qwen VL] primary failed:", primary.errorType || "empty_content");

  if (fallbackModel && fallbackModel !== primaryModel) {
    const fallback = await requestQwenVl({ ...input, apiKey, baseUrl, model: fallbackModel });
    if (fallback.success && fallback.text.trim()) {
      return {
        success: true,
        text: fallback.text,
        provider: "qwen-vl",
        model: fallbackModel,
        fallbackUsed: true,
        fallbackReason: primary.errorType || "primary_empty_content",
        durationMs: Date.now() - startedAt,
        qwenVlDurationMs: Date.now() - qwenStartedAt
      };
    }

    console.info("[Qwen VL] fallback failed:", fallback.errorType || "empty_content");
    return buildFallbackResult({
      startedAt,
      qwenStartedAt,
      model: fallbackModel,
      fallbackUsed: true,
      fallbackReason: primary.errorType || "primary_failed",
      errorType: fallback.errorType || "fallback_empty_content"
    });
  }

  return buildFallbackResult({
    startedAt,
    qwenStartedAt,
    model: primaryModel,
    fallbackUsed: false,
    fallbackReason: primary.errorType || "primary_failed",
    errorType: primary.errorType || "primary_empty_content"
  });
}

async function requestQwenVl(input: QwenVlInput & { apiKey: string; baseUrl: string; model: string }) {
  const requestStartedAt = Date.now();
  const requestUrl = buildChatCompletionsUrl(input.baseUrl);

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
      })
    });

    const responseText = await response.text();
    console.info("[Qwen VL] upstream model:", input.model);
    console.info("[Qwen VL] upstream status:", response.status);
    console.info("[Qwen VL] upstream durationMs:", Date.now() - requestStartedAt);
    console.info("[Qwen VL] upstream response text:", sanitizeLogText(responseText).slice(0, 1000));

    if (!response.ok) {
      return { success: false, text: "", errorType: classifyUpstreamError(response.status, responseText) };
    }

    return { success: true, text: normalizeDiagramText(extractAssistantContent(responseText)), errorType: "" };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[Qwen VL] request error:", sanitizeLogText(message));
    return { success: false, text: "", errorType: classifyNetworkError(message) };
  }
}

function buildFallbackResult(input: {
  startedAt: number;
  qwenStartedAt: number;
  model?: string;
  fallbackUsed: boolean;
  fallbackReason: string;
  errorType: string;
}): QwenVlResult {
  return {
    success: true,
    text: buildDiagramFallbackText(),
    provider: "qwen-vl",
    model: input.model,
    fallbackUsed: input.fallbackUsed,
    fallbackReason: input.fallbackReason,
    durationMs: Date.now() - input.startedAt,
    qwenVlDurationMs: Date.now() - input.qwenStartedAt,
    errorType: input.errorType
  };
}

function buildDiagramFallbackText() {
  return `题目：\n见原题图片。\n\n图形信息：\n${FALLBACK_DIAGRAM_TEXT}\n\n看不清内容：\n图形信息较复杂。`;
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
  return text.replace(/^```(?:txt|text|markdown)?/i, "").replace(/```$/i, "").trim();
}

function classifyUpstreamError(status: number, responseText: string) {
  const text = responseText.toLowerCase();
  if (status === 401 || status === 403) return "auth_error";
  if (/model not found|invalid model|model.*not exist|no such model|模型不存在|模型名/.test(text)) return "model_not_found";
  if (/unsupported.*image|image.*not support|invalid image_url|invalid image url/.test(text)) return "unsupported_image_input";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "upstream_status_error";
  return "upstream_status_error";
}

function classifyNetworkError(message: string) {
  if (/timeout|aborted/i.test(message)) return "timeout_error";
  if (/fetch failed|network|dns|tls|certificate|connection|econn|enotfound|etimedout/i.test(message)) return "network_fetch_failed";
  return "unknown_error";
}

function sanitizeLogText(text: string) {
  return text
    .replace(/sk-[A-Za-z0-9_-]+/g, "sk-***")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer ***")
    .replace(/dashscope_[A-Za-z0-9_-]+/gi, "dashscope_***");
}
