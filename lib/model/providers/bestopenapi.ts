import { buildDiagnosisSystemPrompt, buildDiagnosisUserPrompt, normalizeGrade, normalizeReport } from "@/lib/model/reportPrompt";
import type { ModelProvider } from "@/lib/model/types";
import type { DiagnosisInput, StudyReport } from "@/lib/types";
import { FetchWithRetryError, fetchWithRetry } from "@/lib/utils/fetchWithRetry";

type DiagnosisModelConfig = {
  apiKey: string;
  baseUrl: string;
  model: string;
  requestUrl: string;
  label: "primary" | "fallback";
};

type ModelResponse = {
  ok: boolean;
  responseText: string;
  status: number;
};

export const bestOpenApiProvider: ModelProvider = {
  name: "bestopenapi",
  async diagnose(input) {
    const apiKey = process.env.BESTOPENAPI_API_KEY;
    const baseUrl = process.env.BESTOPENAPI_BASE_URL;
    const model = process.env.BESTOPENAPI_MODEL || "deepseek-v3.2";
    const startedAt = Date.now();

    if (!apiKey) {
      throw new Error("缺少 BESTOPENAPI_API_KEY。请在 Vercel 环境变量中配置，或改用 AI_PROVIDER=mock。");
    }

    if (!baseUrl) {
      throw new Error("缺少 BESTOPENAPI_BASE_URL。请在 Vercel 环境变量中配置怪兽 API 的接口基础地址。");
    }

    const primaryConfig: DiagnosisModelConfig = {
      apiKey,
      baseUrl,
      model,
      requestUrl: buildBestOpenApiUrl(baseUrl),
      label: "primary"
    };
    const fallbackConfig = buildFallbackConfig({ apiKey, baseUrl });
    const fallbackEnabled = Boolean(fallbackConfig);

    console.info("[DIAGNOSE] primaryModel=", primaryConfig.model);
    console.info("[DIAGNOSE] fallbackEnabled=", fallbackEnabled);
    console.info("[DIAGNOSE] fallbackModel=", fallbackConfig?.model || "not_configured");
    console.info("[DIAGNOSE] fallbackBaseUrl=", fallbackConfig?.baseUrl || "not_configured");
    console.info("[BestOpenAPI] request url:", primaryConfig.requestUrl);
    console.info("[BestOpenAPI] model:", primaryConfig.model);
    console.info("[BestOpenAPI] grade:", normalizeGrade(input.grade));
    console.info("[BestOpenAPI] call mode: fetchWithRetry + optional fallback");

    const requestBody = buildDiagnosisRequestBody(input, primaryConfig.model);
    let modelResponse: ModelResponse;
    let finalConfig = primaryConfig;
    let fallbackUsed = false;
    let primaryFailedReason = "none";

    try {
      modelResponse = await requestDiagnosisModel(primaryConfig, requestBody);
      console.info("[DIAGNOSE] primaryStatus=", modelResponse.status);

      if (!modelResponse.ok) {
        primaryFailedReason = classifyBestOpenApiStatus(modelResponse.status, modelResponse.responseText);
        console.info("[DIAGNOSE] primaryFailedReason=", primaryFailedReason);

        if (fallbackConfig && shouldFallbackForStatus(modelResponse.status)) {
          console.info("[DIAGNOSE] fallbackAttemptStart");
          modelResponse = await requestDiagnosisModel(fallbackConfig, buildDiagnosisRequestBody(input, fallbackConfig.model));
          finalConfig = fallbackConfig;
          fallbackUsed = true;
          console.info("[DIAGNOSE] fallbackStatus=", modelResponse.status);
        } else {
          throw new Error(primaryFailedReason);
        }
      }
    } catch (error) {
      primaryFailedReason = getFailureReason(error);
      console.info("[DIAGNOSE] primaryStatus=", getFailureStatus(error) || "no_status");
      console.info("[DIAGNOSE] primaryFailedReason=", primaryFailedReason);

      if (fallbackConfig && shouldFallbackForError(error)) {
        console.info("[DIAGNOSE] fallbackAttemptStart");
        modelResponse = await requestDiagnosisModel(fallbackConfig, buildDiagnosisRequestBody(input, fallbackConfig.model));
        finalConfig = fallbackConfig;
        fallbackUsed = true;
        console.info("[DIAGNOSE] fallbackStatus=", modelResponse.status);
      } else {
        throw error;
      }
    }

    console.info("[DIAGNOSE] fallbackUsed=", fallbackUsed);
    console.info("[DIAGNOSE] finalModel=", finalConfig.model);
    console.info("[DIAGNOSE] totalDurationMs=", Date.now() - startedAt);
    console.info("[BestOpenAPI] response status:", modelResponse.status);
    console.info("[BestOpenAPI] response text:", sanitizeLogText(modelResponse.responseText));

    if (!modelResponse.ok) {
      throw new Error(classifyBestOpenApiStatus(modelResponse.status, modelResponse.responseText));
    }

    const content = extractAssistantContent(modelResponse.responseText);
    const parseStartedAt = Date.now();
    const report = await parseReportFromText(content, input, async (rawText, localError) => {
      console.warn("[BestOpenAPI] local JSON recovery failed:", localError.message);
      return repairReportJsonWithModel({ config: finalConfig, rawText });
    });
    console.info("[BestOpenAPI] reportJsonParseMs:", Date.now() - parseStartedAt);
    const normalizedReport = normalizeReport(report);

    return { ...normalizedReport, grade: normalizeGrade(input.grade) };
  }
};

function buildFallbackConfig({ apiKey, baseUrl }: { apiKey: string; baseUrl: string }): DiagnosisModelConfig | null {
  const fallbackModel = process.env.DIAGNOSIS_FALLBACK_MODEL?.trim();

  if (!fallbackModel) {
    return null;
  }

  const fallbackBaseUrl = process.env.DIAGNOSIS_FALLBACK_BASE_URL?.trim() || baseUrl;
  const fallbackApiKey = process.env.DIAGNOSIS_FALLBACK_API_KEY?.trim() || apiKey;

  return {
    apiKey: fallbackApiKey,
    baseUrl: fallbackBaseUrl,
    model: fallbackModel,
    requestUrl: buildBestOpenApiUrl(fallbackBaseUrl),
    label: "fallback"
  };
}

function buildDiagnosisRequestBody(input: DiagnosisInput, model: string) {
  return {
    model,
    messages: [
      { role: "system", content: buildDiagnosisSystemPrompt(input) },
      { role: "user", content: buildDiagnosisUserPrompt(input) }
    ]
  };
}

async function requestDiagnosisModel(config: DiagnosisModelConfig, body: unknown) {
  return postChatCompletion({
    apiKey: config.apiKey,
    body,
    logPrefix: `[BestOpenAPI] ${config.label}`,
    requestUrl: config.requestUrl,
    retries: 2,
    timeoutMs: 35000
  });
}

async function postChatCompletion({
  apiKey,
  body,
  logPrefix,
  requestUrl,
  retries,
  timeoutMs
}: {
  apiKey: string;
  body: unknown;
  logPrefix: string;
  requestUrl: string;
  retries: number;
  timeoutMs: number;
}) {
  const response = await fetchWithRetry(requestUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body),
    retries,
    timeoutMs,
    onAttemptStart: (log) => {
      console.info(`${logPrefix} attempt ${log.attempt}/${log.maxAttempts} start`);
      console.info(`${logPrefix} final url:`, log.finalUrl);
    },
    onAttempt: (log) => {
      console.info(`${logPrefix} attempt ${log.attempt}/${log.maxAttempts} durationMs:`, log.durationMs);
      console.info(`${logPrefix} attempt status:`, log.status || "no_status");
      console.info(`${logPrefix} attempt errorType:`, log.errorType || "none");
      console.info(`${logPrefix} attempt error message:`, log.errorMessage || "none");
      console.info(`${logPrefix} attempt will retry:`, log.willRetry ? "yes" : "no");
      console.info(`${logPrefix} attempt retryDelayMs:`, log.retryDelayMs);
    }
  });

  return {
    ok: response.ok,
    status: response.status,
    responseText: await response.text()
  };
}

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

function shouldFallbackForStatus(status: number) {
  return status === 502 || status === 503 || status === 504;
}

function shouldFallbackForError(error: unknown) {
  return error instanceof FetchWithRetryError && (error.errorType === "network_fetch_failed" || error.errorType === "timeout_error");
}

function getFailureReason(error: unknown) {
  if (error instanceof FetchWithRetryError) {
    return `${error.errorType}:${error.status || "no_status"}`;
  }

  return error instanceof Error ? error.message : String(error);
}

function getFailureStatus(error: unknown) {
  return error instanceof FetchWithRetryError ? error.status : undefined;
}

function classifyBestOpenApiStatus(status: number, responseText: string) {
  const text = responseText.toLowerCase();

  if (status === 401 || status === 403) return "DIAGNOSE_AUTH_ERROR";
  if (status === 429 || status === 502 || status === 503 || status === 504) return `AI_SERVICE_BUSY:${status}`;
  if (status === 404 || /not found|route|path|endpoint|cannot post|invalid url|404/.test(text)) return "DIAGNOSE_BASE_URL_ERROR";
  if (/model not found|invalid model|model.*not exist|model.*does not exist|no such model|unknown model|模型不存在|模型名/.test(text)) return "DIAGNOSE_MODEL_ERROR";
  if (status >= 500) return `AI_SERVICE_BUSY:${status}`;
  return `DIAGNOSE_UPSTREAM_ERROR:${status}`;
}

function extractAssistantContent(responseText: string) {
  let data: unknown;

  try {
    data = JSON.parse(responseText);
  } catch {
    throw new Error("DIAGNOSE_RESPONSE_JSON_ERROR");
  }

  const content = (data as { choices?: Array<{ message?: { content?: unknown }; text?: unknown }> })?.choices?.[0]?.message?.content;
  const text = (data as { choices?: Array<{ text?: unknown }> })?.choices?.[0]?.text;

  if (typeof content === "string" && content.trim()) {
    return content;
  }

  if (typeof text === "string" && text.trim()) {
    return text;
  }

  throw new Error("DIAGNOSE_EMPTY_CONTENT");
}

async function parseReportFromText(
  text: string,
  input: DiagnosisInput,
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

  try {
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
  } catch (repairError) {
    console.error("[BestOpenAPI] model JSON repair request failed:", repairError);
    console.error("[BestOpenAPI] original assistant content snippet:", sanitizeLogText(text).slice(0, 3000));
  }

  const fallbackReport = buildFallbackReportFromText(text, input);
  if (fallbackReport) {
    console.warn("[BestOpenAPI] using fallback report from assistant text");
    return fallbackReport;
  }

  throw new Error("DIAGNOSE_REPORT_FORMAT_ERROR");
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
  config,
  rawText
}: {
  config: DiagnosisModelConfig;
  rawText: string;
}) {
  const startedAt = Date.now();
  console.info("[BestOpenAPI] model JSON repair start");

  const { responseText, status, ok } = await postChatCompletion({
    apiKey: config.apiKey,
    body: {
      model: config.model,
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
    },
    logPrefix: `[BestOpenAPI] ${config.label}-repair`,
    requestUrl: config.requestUrl,
    retries: 1,
    timeoutMs: 25000
  });

  console.info("[BestOpenAPI] model JSON repair status:", status);
  console.info("[BestOpenAPI] model JSON repair ms:", Date.now() - startedAt);
  console.info("[BestOpenAPI] model JSON repair response:", sanitizeLogText(responseText));

  if (!ok) {
    throw new Error(classifyBestOpenApiStatus(status, responseText));
  }

  return extractAssistantContent(responseText);
}

function buildFallbackReportFromText(text: string, input: DiagnosisInput): StudyReport | null {
  const content = stripMarkdownFence(text)
    .replace(/[{}\[\]"]/g, "")
    .replace(/\s{3,}/g, "\n")
    .trim()
    .slice(0, 1400);

  if (content.length < 80) {
    return null;
  }

  const grade = normalizeGrade(input.grade);
  const subjectName = input.subject === "chemistry" ? "化学" : "物理";
  const chapter = input.chapter && input.chapter !== "不确定" ? input.chapter : "自动识别";
  const weakPoint = input.subject === "chemistry" ? "概念判断与条件识别" : "概念理解与条件分析";

  return {
    grade,
    topicCard: {
      subject: subjectName,
      chapter,
      knowledgePoints: [weakPoint],
      difficulty: "中等"
    },
    choiceAnswer: null,
    conceptCard: {
      oneSentence: "这道题需要先回到题干条件，再判断对应概念和方法。",
      lifeAnalogy: "先看清规则和条件，再决定用哪种方法处理。",
      formulaMeaning: "本题涉及的公式或关系式，需要结合题干条件判断适用范围。",
      commonMistakes: ["只看关键词就套方法", "忽略题干中的限制条件"],
      examFocus: "考试常考你能否准确识别条件、概念和方法适用范围。"
    },
    solutionSteps: [
      { name: "Step 1 找条件", content: "先把题干里的已知条件、问法和限制条件圈出来。" },
      { name: "Step 2 判断考点", content: `本题主要围绕${weakPoint}展开。` },
      { name: "Step 3 选择方法", content: "根据题目条件选择对应概念、公式或判断方法。" },
      { name: "Step 4 列式/推理", content },
      { name: "Step 5 总结套路", content: "下次遇到同类题，先判断条件是否满足，再进入计算或选项排除。" }
    ],
    errorDiagnosis: {
      tags: ["条件判断遗漏", "概念理解不稳"],
      reason: "系统已获得模型返回内容，但报告结构整理不够稳定。本题仍建议先从题干条件和核心概念入手核对。",
      correctUnderstanding: "不要急着套答案，先判断题目真正考查的概念、条件和适用范围。",
      fixMethod: "重新读题时先标出已知条件、关键词和问法，再逐步判断。"
    },
    practiceQuestions: [],
    practiceSummary: {
      completedCount: 0,
      correctCount: 0,
      remainingMistakeTags: ["条件判断遗漏", "概念理解不稳"],
      nextRecommendation: "先看完本题诊断，再点击开始针对练习。"
    },
    reviewAdvice: {
      weakPoint,
      nextStep: "先回看题干条件和概念讲解，再尝试生成同类题训练。",
      trainingDirection: "围绕条件判断和概念适用范围做同类训练。",
      parentSummary: `本题暴露出孩子对【${weakPoint}】还不够稳，建议先回看诊断报告，再完成 3 道同类训练题。`
    }
  };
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
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/,\s*([}\]])/g, "$1")
    .replace(/\u0000/g, "")
    .trim();
}

function sanitizeLogText(text: string) {
  return text
    .replace(/sk-[A-Za-z0-9_-]+/g, "sk-***")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer ***");
}
