import { mockReport } from "@/lib/mockReport";
import { normalizePracticeQuestions } from "@/lib/model/reportPrompt";
import type { Grade, PracticeQuestion, Subject } from "@/lib/types";
import { FetchWithRetryError, fetchWithRetry } from "@/lib/utils/fetchWithRetry";

type GeneratePracticeInput = {
  originalQuestion: string;
  subject: Subject;
  grade?: Grade;
  chapter?: string;
  knowledgePoint?: string;
  difficulty?: string;
  mistakeTags: string[];
  mistakeReason?: string;
  correctAnswer?: string;
  reportSummary?: string;
};

type GeneratePracticeResult = {
  questions: PracticeQuestion[];
  model: string;
  modelCallMs: number;
};

const STUDENT_AI_BUSY_MESSAGE = "AI 服务繁忙，请稍后重试。";

export async function generatePracticeQuestions(input: GeneratePracticeInput): Promise<GeneratePracticeResult> {
  const startedAt = Date.now();
  const provider = (process.env.AI_PROVIDER || "mock").toLowerCase();

  if (provider === "mock") {
    return {
      questions: withDifficulty(mockReport(input.subject, input.chapter || "不确定").practiceQuestions, [], normalizeGrade(input.grade)),
      model: "mock",
      modelCallMs: Date.now() - startedAt
    };
  }

  return generateWithBestOpenApi(input, startedAt);
}

async function generateWithBestOpenApi(input: GeneratePracticeInput, startedAt: number): Promise<GeneratePracticeResult> {
  const apiKey = process.env.BESTOPENAPI_API_KEY;
  const baseUrl = process.env.BESTOPENAPI_BASE_URL;
  const model = process.env.PRACTICE_MODEL || process.env.BESTOPENAPI_MODEL || "deepseek-v3.2";

  if (!apiKey) throw new Error("缺少 BESTOPENAPI_API_KEY。请在 Vercel 环境变量中配置。");
  if (!baseUrl) throw new Error("缺少 BESTOPENAPI_BASE_URL。请在 Vercel 环境变量中配置。");

  const requestUrl = buildChatCompletionsUrl(baseUrl);
  const grade = normalizeGrade(input.grade);
  const response = await fetchWithRetry(requestUrl, {
    method: "POST",
    timeoutMs: 30000,
    retries: 2,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: buildPracticeSystemPrompt(grade) },
        { role: "user", content: buildPracticeUserPrompt({ ...input, grade }) }
      ]
    }),
    onAttemptStart: (log) => {
      console.info(`[Practice Generate API] attempt ${log.attempt}/${log.maxAttempts} start`);
      console.info("[Practice Generate API] request url:", log.finalUrl);
      console.info("[Practice Generate API] model:", model);
      console.info("[Practice Generate API] grade:", grade);
    },
    onAttempt: (log) => {
      console.info(`[Practice Generate API] attempt ${log.attempt}/${log.maxAttempts} result`);
      console.info("[Practice Generate API] durationMs:", log.durationMs);
      console.info("[Practice Generate API] status:", log.status || "none");
      console.info("[Practice Generate API] errorType:", log.errorType || "none");
      console.info("[Practice Generate API] willRetry:", log.willRetry ? "yes" : "no");
    }
  });

  const responseText = await response.text();
  if (!response.ok) {
    throw new Error(`同类题生成失败：${response.status} ${responseText.slice(0, 200)}`);
  }

  const content = extractAssistantContent(responseText);
  const rawQuestions = parseQuestionsFromText(content);
  return {
    questions: withDifficulty(normalizePracticeQuestions(rawQuestions, input.mistakeTags).slice(0, 3), rawQuestions, grade),
    model,
    modelCallMs: Date.now() - startedAt
  };
}

function buildPracticeSystemPrompt(grade: Grade) {
  return [
    "你是练会物化的同类题出题老师。练会物化 = 高中物理化学 AI错因陪练系统。",
    `学生当前年级：${grade}。请生成适合该年级阶段的同类训练题。`,
    getGradePracticeStrategy(grade),
    "只生成 3 道针对练习题，不要重新生成诊断报告。",
    "题目必须围绕原题考点和错因，不能只是把原题换几个字。",
    "解析要简洁清楚，避免过长。",
    "只输出严格 JSON，不要 Markdown。"
  ].join("\n");
}

function buildPracticeUserPrompt(input: GeneratePracticeInput) {
  const grade = normalizeGrade(input.grade);

  return JSON.stringify(
    {
      originalQuestion: input.originalQuestion,
      subject: input.subject === "physics" ? "物理" : "化学",
      grade,
      chapter: input.chapter || "不确定",
      knowledgePoint: input.knowledgePoint || "不确定",
      difficulty: input.difficulty || "中等",
      mistakeTags: input.mistakeTags,
      mistakeReason: input.mistakeReason || "未提供",
      correctAnswer: input.correctAnswer || "未提供",
      reportSummary: input.reportSummary || "未提供",
      requirements: [
        "生成 3 道题：基础巩固题、同难度变式题、易错陷阱题。",
        "基础巩固题用于确认核心概念是否真正理解。",
        "同难度变式题与原题考点一致，但条件、问法、数字或情境要变化。",
        "易错陷阱题针对原错因设置陷阱。",
        "每道题 explanation 控制在 2-4 句，hint 控制在 1 句。"
      ],
      outputShape: {
        practiceQuestions: [
          { id: "basic-1", title: "基础巩固题", purpose: "训练目的", question: "题目", difficulty: grade === "高一" ? "基础" : "基础巩固", answer: "答案", explanation: "简洁解析", hint: "提示" },
          { id: "similar-1", title: "同难度变式题", purpose: "训练目的", question: "题目", difficulty: grade === "高三" ? "高考同难度" : "中等", answer: "答案", explanation: "简洁解析", hint: "提示" },
          { id: "trap-1", title: "易错陷阱题", purpose: "训练目的", question: "题目", difficulty: grade === "高三" ? "高考易错" : "中等或较难", answer: "答案", explanation: "简洁解析", hint: "提示" }
        ]
      }
    },
    null,
    2
  );
}

function getGradePracticeStrategy(grade: Grade) {
  if (grade === "高一") {
    return "高一策略：基础巩固题更简单，帮助理解概念；同难度变式不要跨度太大；易错陷阱题以基础定义和条件判断为主。";
  }

  if (grade === "高三") {
    return "高三策略：基础巩固题用于查漏；同难度变式更接近高考题表达；易错陷阱题突出高考常见设坑、排除法和综合判断。";
  }

  return "高二策略：基础巩固题围绕本章核心概念；同难度变式贴近原题难度；易错陷阱题围绕原错因设计。";
}

function parseQuestionsFromText(text: string): unknown[] {
  const jsonText = extractJsonObject(text);
  if (!jsonText) throw new Error("同类题生成结果不是有效 JSON。");
  const parsed = JSON.parse(jsonText) as { practiceQuestions?: unknown[] } | unknown[];
  return Array.isArray(parsed) ? parsed : Array.isArray(parsed.practiceQuestions) ? parsed.practiceQuestions : [];
}

function withDifficulty(questions: PracticeQuestion[], rawQuestions: unknown[], grade: Grade) {
  const fallback = grade === "高一" ? ["基础", "基础到中等", "基础易错"] : grade === "高三" ? ["查漏基础", "高考同难度", "高考易错"] : ["基础", "中等", "中等或较难"];
  return questions.map((question, index) => {
    const raw = rawQuestions[index] as { difficulty?: unknown } | undefined;
    const difficulty = typeof raw?.difficulty === "string" && raw.difficulty.trim() ? raw.difficulty.trim() : question.difficulty || fallback[index] || "中等";
    return { ...question, difficulty };
  });
}

function normalizeGrade(value: unknown): Grade {
  return value === "高一" || value === "高三" ? value : "高二";
}

function extractAssistantContent(responseText: string) {
  try {
    const data = JSON.parse(responseText) as { choices?: Array<{ message?: { content?: string }; text?: string }> };
    return data.choices?.[0]?.message?.content || data.choices?.[0]?.text || responseText;
  } catch {
    return responseText;
  }
}

function extractJsonObject(text: string) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)?.[1];
  const candidate = fenced || text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start >= 0 && end > start) return candidate.slice(start, end + 1);
  const arrayStart = candidate.indexOf("[");
  const arrayEnd = candidate.lastIndexOf("]");
  if (arrayStart >= 0 && arrayEnd > arrayStart) return candidate.slice(arrayStart, arrayEnd + 1);
  return null;
}

function buildChatCompletionsUrl(baseUrl: string) {
  const cleanBaseUrl = baseUrl.trim().replace(/\/+$/, "");
  if (/\/chat\/completions(?:\?.*)?$/i.test(cleanBaseUrl) || /\/chat\/completions\b/i.test(cleanBaseUrl)) return cleanBaseUrl;
  if (/\/v1$/i.test(cleanBaseUrl)) return `${cleanBaseUrl}/chat/completions`;
  return `${cleanBaseUrl}/v1/chat/completions`;
}

export function classifyPracticeGenerateError(error: unknown) {
  if (error instanceof FetchWithRetryError) {
    return STUDENT_AI_BUSY_MESSAGE;
  }

  const rawMessage = error instanceof Error ? error.message : "";
  console.warn("[Practice Generate API] student-safe error returned. Raw error kept in server logs only:", rawMessage);
  return STUDENT_AI_BUSY_MESSAGE;
}
