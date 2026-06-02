import { buildDiagnosisSystemPrompt, buildDiagnosisUserPrompt, normalizeReport } from "@/lib/model/reportPrompt";
import type { ModelProvider } from "@/lib/model/types";
import type { StudyReport } from "@/lib/types";
import { fetchWithRetry, type FetchAttemptLog, type FetchAttemptStartLog } from "@/lib/utils/fetchWithRetry";

export const bestOpenApiProvider: ModelProvider = {
  name: "bestopenapi",
  async diagnose(input) {
    const apiKey = process.env.BESTOPENAPI_API_KEY;
    const baseUrl = process.env.BESTOPENAPI_BASE_URL;
    const model = process.env.BESTOPENAPI_MODEL || "deepseek-v3.2";

    if (!apiKey) {
      throw new Error("缺少 BESTOPENAPI_API_KEY。请在 Vercel 环境变量中配置，或改用 AI_PROVIDER=mock。");
    }

    if (!baseUrl) {
      throw new Error("缺少 BESTOPENAPI_BASE_URL。请在 Vercel 环境变量中配置怪兽 API 的接口基础地址。");
    }

    const requestUrl = buildBestOpenApiUrl(baseUrl);
    const requestBody = {
      model,
      messages: [
        { role: "system", content: buildDiagnosisSystemPrompt(input) },
        { role: "user", content: buildDiagnosisUserPrompt(input) }
      ]
    };

    console.info("[BestOpenAPI] request url:", requestUrl);
    console.info("[BestOpenAPI] model:", model);

    const response = await fetchWithRetry(requestUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(requestBody),
      retries: 2,
      timeoutMs: 35000,
      onAttemptStart: (log) => logDiagnosisAttemptStart(log, model),
      onAttempt: (log) => logDiagnosisAttempt(log, model)
    });

    const responseText = await response.text();
    console.info("[BestOpenAPI] response status:", response.status);
    console.info("[BestOpenAPI] response text:", sanitizeLogText(responseText));

    if (!response.ok) {
      throw new Error(classifyBestOpenApiStatus(response.status, responseText));
    }

    const content = extractAssistantContent(responseText);
    const report = parseReportFromText(content);

    return normalizeReport(report);
  }
};

function buildBestOpenApiUrl(baseUrl: string) {
  const normalized = baseUrl.trim().replace(/\/+$/, "");

  if (/\/chat\/completions(?:\?.*)?$/i.test(normalized) || /\/chat\/completions\b/i.test(normalized)) {
    return normalized;
  }

  if (/\/v1$/i.test(normalized)) {
    return `${normalized}/chat/completions`;
  }

  return `${normalized}/v1/chat/completions`;
}

function classifyBestOpenApiStatus(status: number, responseText: string) {
  const text = responseText.toLowerCase();

  if (status === 401 || status === 403) return "API Key 或模型权限异常。";
  if (status === 404 || /not found|route|path|endpoint|cannot post|invalid url|404/.test(text)) return "请检查 BESTOPENAPI_BASE_URL。";
  if (/model not found|invalid model|model.*not exist|model.*does not exist|no such model|unknown model|模型不存在|模型名/.test(text)) return "请检查 BESTOPENAPI_MODEL。";
  return "BestOpenAPI 调用失败。请在 Vercel 日志中查看上游返回详情。";
}

function logDiagnosisAttemptStart(log: FetchAttemptStartLog, model: string) {
  console.info("[BestOpenAPI] attempt start:", `${log.attempt}/${log.maxAttempts}`);
  console.info("[BestOpenAPI] attempt number:", log.attempt);
  console.info("[BestOpenAPI] max attempts:", log.maxAttempts);
  console.info("[BestOpenAPI] attempt final URL:", log.finalUrl);
  console.info("[BestOpenAPI] attempt model:", model);
}

function logDiagnosisAttempt(log: FetchAttemptLog, model: string) {
  console.info("[BestOpenAPI] attempt result:", `${log.attempt}/${log.maxAttempts}`);
  console.info("[BestOpenAPI] attempt number:", log.attempt);
  console.info("[BestOpenAPI] max attempts:", log.maxAttempts);
  console.info("[BestOpenAPI] attempt final URL:", log.finalUrl);
  console.info("[BestOpenAPI] attempt model:", model);
  console.info("[BestOpenAPI] attempt duration ms:", log.durationMs);
  console.info("[BestOpenAPI] attempt status:", log.status || "not available");
  console.info("[BestOpenAPI] attempt errorType:", log.errorType || "none");
  console.info("[BestOpenAPI] attempt error message:", log.errorMessage ? sanitizeLogText(log.errorMessage) : "none");
  console.info("[BestOpenAPI] attempt will retry:", log.willRetry ? "yes" : "no");
  console.info("[BestOpenAPI] retry delay ms:", log.retryDelayMs);
}

function extractAssistantContent(responseText: string) {
  let data: unknown;

  try {
    data = JSON.parse(responseText);
  } catch {
    throw new Error("BestOpenAPI 返回内容不是有效 JSON。请在 Vercel 日志中查看完整上游返回。");
  }

  const content = (data as { choices?: Array<{ message?: { content?: unknown }; text?: unknown }> })?.choices?.[0]?.message?.content;
  const text = (data as { choices?: Array<{ text?: unknown }> })?.choices?.[0]?.text;

  if (typeof content === "string" && content.trim()) {
    return content;
  }

  if (typeof text === "string" && text.trim()) {
    return text;
  }

  throw new Error("BestOpenAPI 没有返回可解析的错题诊断内容。请在 Vercel 日志中查看完整上游返回。");
}

function parseReportFromText(text: string): StudyReport {
  try {
    return JSON.parse(text) as StudyReport;
  } catch {
    const jsonText = extractJsonObject(text);

    if (!jsonText) {
      throw new Error("BestOpenAPI 返回的内容不是严格 JSON，且未能从文本中提取 JSON。请尝试更换支持文本/聊天的模型。");
    }

    try {
      return JSON.parse(jsonText) as StudyReport;
    } catch {
      throw new Error("BestOpenAPI 返回的内容包含 JSON 片段，但格式仍无法解析。请在 Vercel 日志中查看模型原文。");
    }
  }
}

function extractJsonObject(text: string) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)?.[1];
  const candidate = fenced || text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");

  if (start === -1 || end === -1 || end <= start) {
    return null;
  }

  return candidate.slice(start, end + 1);
}

function sanitizeLogText(text: string) {
  return text
    .replace(/sk-[A-Za-z0-9_-]+/g, "sk-***")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer ***");
}
