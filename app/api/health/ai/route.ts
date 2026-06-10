import { NextResponse } from "next/server";
import { getDiagnosisHealthSnapshot } from "@/lib/model/providers/bestopenapi";
import { FetchWithRetryError, fetchWithRetry } from "@/lib/utils/fetchWithRetry";

export const runtime = "nodejs";

type ErrorType =
  | "missing_env"
  | "invalid_base_url"
  | "network_fetch_failed"
  | "timeout_error"
  | "upstream_status_error"
  | "auth_error"
  | "model_not_found"
  | "unsupported_image_input"
  | "json_parse_error"
  | "unknown_error";

type EnvCheck = {
  key: string;
  label: string;
  exists: boolean;
};

type UrlCheck = {
  success: boolean;
  baseUrlConfigured: boolean;
  startsWithHttps: boolean;
  hasDuplicatedChatPath: boolean;
  finalUrl: string;
  errorType?: ErrorType;
  message: string;
};

type HealthTest = {
  name: string;
  label: string;
  provider: string;
  model?: string;
  finalUrl?: string;
  success: boolean;
  status?: number;
  durationMs?: number;
  responseSnippet?: string;
  errorType?: ErrorType;
  message: string;
  suggestion: string;
};

const TEST_IMAGE_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l86PYwAAAABJRU5ErkJggg==";

export async function GET() {
  return NextResponse.json({ success: false, message: "请使用 POST 并输入内部访问密码。" }, { status: 405 });
}

export async function POST(request: Request) {
  const password = process.env.MODEL_TEST_PASSWORD;

  if (!password) {
    return NextResponse.json(
      { success: false, message: "需要先配置 MODEL_TEST_PASSWORD 环境变量。" },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();

    if (body.password !== password) {
      return NextResponse.json({ success: false, message: "密码不正确。" }, { status: 401 });
    }

    const diagnosisRouting = getDiagnosisHealthSnapshot();
    const envChecks = buildEnvChecks();
    const primaryBaseUrl = process.env.DIAG_PRIMARY_BASE_URL || process.env.BESTOPENAPI_BASE_URL || "";
    const primaryModel = process.env.DIAG_PRIMARY_MODEL || process.env.BESTOPENAPI_MODEL;
    const urlCheck = checkBaseUrl(primaryBaseUrl);
    const textModel = await runChatHealthTest({
      name: "textModel",
      label: "文字模型连通性",
      model: primaryModel,
      urlCheck,
      messages: [{ role: "user", content: "请只回复 OK" }]
    });
    const visionTextModel = await runChatHealthTest({
      name: "visionTextModel",
      label: "视觉模型连通性",
      model: process.env.BESTOPENAPI_VISION_MODEL,
      urlCheck,
      messages: [{ role: "user", content: "请只回复 OK" }]
    });
    const visionImageInput = await runChatHealthTest({
      name: "visionImageInput",
      label: "图片输入兼容性",
      model: process.env.BESTOPENAPI_VISION_MODEL,
      urlCheck,
      messages: [
        {
          role: "system",
          content: "你是图片输入兼容性测试助手。只需确认是否能看到图片，不要展开解释。"
        },
        {
          role: "user",
          content: [
            { type: "text", text: "这是一张 1x1 测试图片。请只回复 OK。" },
            { type: "image_url", image_url: { url: TEST_IMAGE_DATA_URL, detail: "low" } }
          ]
        }
      ]
    });

    const recommendations = buildRecommendations([textModel, visionTextModel, visionImageInput], urlCheck, diagnosisRouting);

    return NextResponse.json({
      success: true,
      generatedAt: new Date().toISOString(),
      envChecks,
      urlCheck,
      diagnosisRouting,
      textModel,
      visionTextModel,
      visionImageInput,
      recommendations
    });
  } catch (error) {
    console.error("[AI Health] route error:", sanitizeLogText(error instanceof Error ? error.message : String(error)));

    return NextResponse.json(
      { success: false, message: "健康检查失败，请稍后重试。" },
      { status: 400 }
    );
  }
}

function buildEnvChecks(): EnvCheck[] {
  return [
    { key: "AI_PROVIDER", label: "AI_PROVIDER", exists: Boolean(process.env.AI_PROVIDER) },
    { key: "DIAG_PRIMARY_BASE_URL", label: "DIAG_PRIMARY_BASE_URL", exists: Boolean(process.env.DIAG_PRIMARY_BASE_URL) },
    { key: "DIAG_PRIMARY_MODEL", label: "DIAG_PRIMARY_MODEL", exists: Boolean(process.env.DIAG_PRIMARY_MODEL) },
    { key: "DIAG_PRIMARY_API_KEY", label: "DIAG_PRIMARY_API_KEY", exists: Boolean(process.env.DIAG_PRIMARY_API_KEY) },
    { key: "DIAG_SECONDARY_BASE_URL", label: "DIAG_SECONDARY_BASE_URL", exists: Boolean(process.env.DIAG_SECONDARY_BASE_URL) },
    { key: "DIAG_SECONDARY_MODEL", label: "DIAG_SECONDARY_MODEL", exists: Boolean(process.env.DIAG_SECONDARY_MODEL) },
    { key: "DIAG_SECONDARY_API_KEY", label: "DIAG_SECONDARY_API_KEY", exists: Boolean(process.env.DIAG_SECONDARY_API_KEY) },
    { key: "BESTOPENAPI_BASE_URL", label: "BESTOPENAPI_BASE_URL", exists: Boolean(process.env.BESTOPENAPI_BASE_URL) },
    { key: "BESTOPENAPI_MODEL", label: "BESTOPENAPI_MODEL", exists: Boolean(process.env.BESTOPENAPI_MODEL) },
    { key: "BESTOPENAPI_API_KEY", label: "BESTOPENAPI_API_KEY", exists: Boolean(process.env.BESTOPENAPI_API_KEY) },
    { key: "OCR_PROVIDER", label: "OCR_PROVIDER", exists: Boolean(process.env.OCR_PROVIDER) },
    { key: "BESTOPENAPI_VISION_MODEL", label: "BESTOPENAPI_VISION_MODEL", exists: Boolean(process.env.BESTOPENAPI_VISION_MODEL) },
    { key: "MODEL_TEST_PASSWORD", label: "MODEL_TEST_PASSWORD", exists: Boolean(process.env.MODEL_TEST_PASSWORD) }
  ];
}

function checkBaseUrl(baseUrl: string): UrlCheck {
  const trimmed = baseUrl.trim();
  const finalUrl = trimmed ? buildChatCompletionsUrl(trimmed) : "";
  const startsWithHttps = trimmed.startsWith("https://");
  const hasDuplicatedChatPath = /\/chat\/completions.*\/chat\/completions/i.test(trimmed);
  const success = Boolean(trimmed) && startsWithHttps && !hasDuplicatedChatPath && Boolean(finalUrl);

  return {
    success,
    baseUrlConfigured: Boolean(trimmed),
    startsWithHttps,
    hasDuplicatedChatPath,
    finalUrl,
    errorType: success ? undefined : "invalid_base_url",
    message: success ? "Base URL 格式看起来正常。" : "Base URL 需要以 https:// 开头，且不要重复包含 /chat/completions。"
  };
}

function buildChatCompletionsUrl(baseUrl: string) {
  const normalized = baseUrl.trim().replace(/\/+$/, "");

  if (/\/chat\/completions(?:\?.*)?$/i.test(normalized) || /\/chat\/completions\b/i.test(normalized)) {
    return normalized;
  }

  if (/\/v1$/i.test(normalized)) {
    return `${normalized}/chat/completions`;
  }

  return `${normalized}/v1/chat/completions`;
}

async function runChatHealthTest(input: {
  name: string;
  label: string;
  model?: string;
  urlCheck: UrlCheck;
  messages: Array<Record<string, unknown>>;
}): Promise<HealthTest> {
  const provider = "bestopenapi";
  const apiKey = process.env.DIAG_PRIMARY_API_KEY || process.env.BESTOPENAPI_API_KEY;
  const startedAt = Date.now();

  if (!apiKey || !input.model) {
    const result = buildFailure(input, provider, input.model, input.urlCheck.finalUrl, "missing_env", "缺少 API Key 或模型环境变量。", startedAt);
    logHealthResult(result);
    return result;
  }

  if (!input.urlCheck.success) {
    const result = buildFailure(input, provider, input.model, input.urlCheck.finalUrl, "invalid_base_url", input.urlCheck.message, startedAt);
    logHealthResult(result);
    return result;
  }

  const requestBody = {
    model: input.model,
    messages: input.messages
  };

  try {
    const response = await fetchWithRetry(input.urlCheck.finalUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(requestBody),
      retries: 2,
      timeoutMs: 18000
    });
    const responseText = await response.text();
    const durationMs = Date.now() - startedAt;
    const responseSnippet = sanitizeLogText(responseText).slice(0, 500);
    const errorType = response.ok ? validateJsonResponse(responseText) : classifyStatusError(response.status, responseText);
    const success = response.ok && !errorType;
    const result: HealthTest = {
      name: input.name,
      label: input.label,
      provider,
      model: input.model,
      finalUrl: input.urlCheck.finalUrl,
      success,
      status: response.status,
      durationMs,
      responseSnippet,
      errorType: errorType || undefined,
      message: success ? "请求成功。" : buildErrorMessage(errorType || "upstream_status_error"),
      suggestion: buildSuggestion(errorType || undefined, input.name)
    };

    logHealthResult(result);
    return result;
  } catch (error) {
    const errorType = classifyFetchError(error);
    const result = buildFailure(
      input,
      provider,
      input.model,
      input.urlCheck.finalUrl,
      errorType,
      sanitizeLogText(error instanceof Error ? error.message : String(error)),
      startedAt
    );
    logHealthResult(result);
    return result;
  }
}

function buildFailure(
  input: { name: string; label: string },
  provider: string,
  model: string | undefined,
  finalUrl: string | undefined,
  errorType: ErrorType,
  message: string,
  startedAt: number
): HealthTest {
  return {
    name: input.name,
    label: input.label,
    provider,
    model,
    finalUrl,
    success: false,
    durationMs: Date.now() - startedAt,
    errorType,
    message,
    suggestion: buildSuggestion(errorType, input.name)
  };
}

function validateJsonResponse(responseText: string): ErrorType | null {
  try {
    JSON.parse(responseText);
    return null;
  } catch {
    return "json_parse_error";
  }
}

function classifyFetchError(error: unknown): ErrorType {
  if (error instanceof FetchWithRetryError) {
    return error.errorType;
  }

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

function classifyStatusError(status: number, responseText: string): ErrorType {
  const text = responseText.toLowerCase();

  if (status === 401 || status === 403) return "auth_error";
  if (/base64|data url|data-url|data:image|invalid image_url|invalid image url|unsupported image url/.test(text)) return "unsupported_image_input";
  if (/vision|image input|image_input|image-url|image_url|multimodal|unsupported.*image|not support.*image|content.*image/.test(text)) return "unsupported_image_input";
  if (/model not found|invalid model|model.*not exist|model.*does not exist|no such model|unknown model|模型不存在|模型名/.test(text)) return "model_not_found";
  if (status === 404) return "model_not_found";
  return "upstream_status_error";
}

function buildErrorMessage(errorType: ErrorType) {
  const messages: Record<ErrorType, string> = {
    missing_env: "缺少必要环境变量。",
    invalid_base_url: "Base URL 格式异常。",
    network_fetch_failed: "Vercel 后端无法连接当前 AI API 域名。",
    timeout_error: "请求超时。",
    upstream_status_error: "上游 API 返回非成功状态。",
    auth_error: "API Key 或模型权限异常。",
    model_not_found: "Base URL 或模型名称可能不正确。",
    unsupported_image_input: "当前模型或平台可能不支持 base64 image_url 图片输入。",
    json_parse_error: "上游返回不是有效 JSON。",
    unknown_error: "未知错误。"
  };

  return messages[errorType];
}

function buildSuggestion(errorType?: ErrorType, testName?: string) {
  if (!errorType) return "当前检查通过。";

  if (errorType === "network_fetch_failed") {
    return "Vercel 后端到当前 AI API 域名连接失败，可能是跨境网络、DNS/TLS、服务商限制或 Vercel 出口网络波动。建议启用自动重试，或考虑国内服务器/备用 API。";
  }

  if (errorType === "timeout_error") {
    return "上游响应过慢，建议缩短 prompt、压缩图片、增加超时与重试，或更换更快模型。";
  }

  if (errorType === "unsupported_image_input" || testName === "visionImageInput") {
    return "文本接口可用，但图片输入格式可能不兼容。建议更换支持 image_url/base64 的视觉模型，或改为临时图片 URL 方案。";
  }

  if (errorType === "auth_error") return "API Key 或模型权限异常。";
  if (errorType === "model_not_found") return "Base URL 或模型名称可能不正确。";
  if (errorType === "invalid_base_url") return "请检查诊断 Base URL，建议使用 https://xxx/v1 或完整 /v1/chat/completions 地址。";
  if (errorType === "missing_env") return "请在 Vercel Production 环境变量中补齐对应配置，并重新部署。";
  if (errorType === "json_parse_error") return "请检查服务商是否返回 OpenAI-compatible JSON 格式。";

  return "请查看 Vercel Logs 中该检查项的详细日志。";
}

function buildRecommendations(tests: HealthTest[], urlCheck: UrlCheck, diagnosisRouting: ReturnType<typeof getDiagnosisHealthSnapshot>) {
  const items = new Set<string>();

  if (!urlCheck.success) items.add(buildSuggestion("invalid_base_url"));
  if (!diagnosisRouting.secondaryConfigured) items.add("尚未配置备用诊断模型；主通道过载时只能提示用户稍后重试。");
  if (diagnosisRouting.circuitOpen) items.add("主诊断线路当前处于短时熔断状态，系统会优先使用备用诊断线路。熔断结束后会自动恢复检测主线路。");

  for (const test of tests) {
    if (!test.success) items.add(test.suggestion);
  }

  if (tests.some((test) => test.name === "textModel" && test.success) && tests.some((test) => test.name === "visionImageInput" && !test.success)) {
    items.add("文本接口可用，但图片输入格式可能不兼容。建议更换支持 image_url/base64 的视觉模型，或改为临时图片 URL 方案。");
  }

  if (items.size === 0) items.add("当前 AI 接口健康检查通过。若正式图片仍慢，可继续优化图片压缩和重试策略。");

  return Array.from(items);
}

function logHealthResult(result: HealthTest) {
  console.info("[AI Health] check:", result.name);
  console.info("[AI Health] final URL:", result.finalUrl || "not available");
  console.info("[AI Health] provider:", result.provider);
  console.info("[AI Health] model:", result.model || "not configured");
  console.info("[AI Health] duration ms:", result.durationMs ?? 0);
  console.info("[AI Health] status:", result.status || "not available");
  console.info("[AI Health] errorType:", result.errorType || "none");
  console.info("[AI Health] error message:", sanitizeLogText(result.message));
}

function sanitizeLogText(text: string) {
  return text
    .replace(/sk-[A-Za-z0-9_-]+/g, "sk-***")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer ***");
}
