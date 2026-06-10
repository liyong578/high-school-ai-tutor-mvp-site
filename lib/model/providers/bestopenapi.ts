import { buildDiagnosisSystemPrompt, buildDiagnosisUserPrompt, normalizeGrade, normalizeReport } from "@/lib/model/reportPrompt";
import type { ModelProvider } from "@/lib/model/types";
import type { StudyReport } from "@/lib/types";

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
    console.info("[BestOpenAPI] grade:", normalizeGrade(input.grade));
    console.info("[BestOpenAPI] call mode: direct fetch");

    const response = await fetch(requestUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(requestBody)
    });

    const responseText = await response.text();
    console.info("[BestOpenAPI] response status:", response.status);
    console.info("[BestOpenAPI] response text:", sanitizeLogText(responseText));

    if (!response.ok) {
      throw new Error(classifyBestOpenApiStatus(response.status, responseText));
    }

    const content = extractAssistantContent(responseText);
    const parseStartedAt = Date.now();
    const report = await parseReportFromText(content, async (rawText, localError) => {
      console.warn("[BestOpenAPI] local JSON recovery failed:", localError.message);
      return repairReportJsonWithModel({ apiKey, model, requestUrl, rawText });
    });
    console.info("[BestOpenAPI] reportJsonParseMs:", Date.now() - parseStartedAt);
    const normalizedReport = normalizeReport(report);

    return { ...normalizedReport, grade: normalizeGrade(input.grade) };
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

async function parseReportFromText(
  text: string,
  repairWithModel: (rawText: string, localError: Error) => Promise<string>
): Promise<StudyReport> {
  const candidates = buildJsonCandidates(text);
  let lastError: Error | null = null;

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate) as StudyReport;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error("JSON parse failed");
    }
  }

  const localError = lastError || new Error("未能从模型返回内容中提取可解析 JSON");
  const repairedText = await repairWithModel(text, localError);
  const repairedCandidates = buildJsonCandidates(repairedText);

  for (const candidate of repairedCandidates) {
    try {
      console.info("[BestOpenAPI] model JSON repair succeeded");
      return JSON.parse(candidate) as StudyReport;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error("repaired JSON parse failed");
    }
  }

  console.error("[BestOpenAPI] model JSON repair failed. Last error:", lastError?.message);
  console.error("[BestOpenAPI] original assistant content snippet:", sanitizeLogText(text).slice(0, 3000));
  console.error("[BestOpenAPI] repaired content snippet:", sanitizeLogText(repairedText).slice(0, 3000));
  throw new Error("报告内容格式需要重新整理，请重新提交一次。");
}

function buildJsonCandidates(text: string) {
  const candidates = new Set<string>();
  const stripped = stripMarkdownFence(text).trim();
  const balanced = extractBalancedJsonObject(stripped);
  const firstLast = extractJsonObject(stripped);

  addCandidate(candidates, text);
  addCandidate(candidates, stripped);
  addCandidate(candidates, balanced);
  addCandidate(candidates, firstLast);

  for (const candidate of Array.from(candidates)) {
    addCandidate(candidates, cleanupJsonText(candidate));
  }

  return Array.from(candidates).filter(Boolean);
}

function addCandidate(candidates: Set<string>, value: string | null) {
  const normalized = value?.trim();
  if (normalized) candidates.add(normalized);
}

async function repairReportJsonWithModel({
  apiKey,
  model,
  requestUrl,
  rawText
}: {
  apiKey: string;
  model: string;
  requestUrl: string;
  rawText: string;
}) {
  const startedAt = Date.now();
  console.info("[BestOpenAPI] model JSON repair start");

  const response = await fetch(requestUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "system",
          content: "你只负责把输入内容整理成严格合法 JSON。不要解释，不要 Markdown，不要代码块，不要新增与原文无关的信息。"
        },
        {
          role: "user",
          content: [
            "下面是一次错题诊断报告的模型输出，但 JSON 格式可能不合法。",
            "请在不改变字段含义和内容的前提下，修复为完整、严格、可被 JSON.parse 解析的 JSON 对象。",
            "只输出 JSON 对象本身，不要输出任何说明文字。",
            "模型原文：",
            rawText
          ].join("\n")
        }
      ]
    })
  });

  const responseText = await response.text();
  console.info("[BestOpenAPI] model JSON repair status:", response.status);
  console.info("[BestOpenAPI] model JSON repair ms:", Date.now() - startedAt);
  console.info("[BestOpenAPI] model JSON repair response:", sanitizeLogText(responseText));

  if (!response.ok) {
    throw new Error(classifyBestOpenApiStatus(response.status, responseText));
  }

  return extractAssistantContent(responseText);
}

function stripMarkdownFence(text: string) {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)?.[1];
  return fenced || trimmed.replace(/```(?:json)?/gi, "").replace(/```/g, "");
}

function extractJsonObject(text: string) {
  const candidate = stripMarkdownFence(text);
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");

  if (start === -1 || end === -1 || end <= start) {
    return null;
  }

  return candidate.slice(start, end + 1);
}

function extractBalancedJsonObject(text: string) {
  const start = text.indexOf("{");
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < text.length; index += 1) {
    const char = text[index];

    if (escaped) {
      escaped = false;
      continue;
    }

    if (char === "\\") {
      escaped = true;
      continue;
    }

    if (char === '"') {
      inString = !inString;
      continue;
    }

    if (inString) continue;

    if (char === "{") depth += 1;
    if (char === "}") depth -= 1;

    if (depth === 0) {
      return text.slice(start, index + 1);
    }
  }

  return null;
}

function cleanupJsonText(text: string) {
  return stripMarkdownFence(text)
    .replace(/^\uFEFF/, "")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/,\s*([}\]])/g, "$1")
    .replace(/\u0000/g, "")
    .trim();
}

function sanitizeLogText(text: string) {
  return text
    .replace(/sk-[A-Za-z0-9_-]+/g, "sk-***")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer ***");
}
