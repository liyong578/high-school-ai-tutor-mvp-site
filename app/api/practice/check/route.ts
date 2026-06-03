import { NextResponse } from "next/server";
import { getAuthSessionFromRequest } from "@/lib/auth/session";

export const runtime = "nodejs";

type PracticeCheckInput = {
  originalQuestion: string;
  practiceQuestion: string;
  expectedAnswer: string;
  studentAnswer: string;
  studentReasoning: string;
  subject: string;
  mistakeTags: string[];
};

type PracticeCheckResult = {
  success: true;
  isCorrect: boolean;
  isReasoningCorrect: boolean;
  feedback: string;
  nextHint: string;
  stillHasMistakeTag: string[];
  shouldReviewConcept: boolean;
};

export async function POST(request: Request) {
  const session = getAuthSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { success: false, message: "请先填写手机号、学生信息和体验码，通过验证后再使用同类题陪练。", errorType: "auth_required" },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const input: PracticeCheckInput = {
      originalQuestion: safeString(body.originalQuestion),
      practiceQuestion: safeString(body.practiceQuestion),
      expectedAnswer: safeString(body.expectedAnswer),
      studentAnswer: safeString(body.studentAnswer),
      studentReasoning: safeString(body.studentReasoning),
      subject: safeString(body.subject),
      mistakeTags: Array.isArray(body.mistakeTags) ? body.mistakeTags.map(String).filter(Boolean) : []
    };

    if (!input.practiceQuestion || !input.expectedAnswer || !input.studentAnswer) {
      return NextResponse.json({ success: false, message: "请先填写答案后再提交。" }, { status: 400 });
    }

    const modelResult = await tryBestOpenApiCheck(input);
    return NextResponse.json(modelResult || heuristicCheck(input));
  } catch (error) {
    console.error("[Practice Check API] error:", error);
    return NextResponse.json({ success: false, message: "答案判断失败，请稍后重试。" }, { status: 400 });
  }
}

async function tryBestOpenApiCheck(input: PracticeCheckInput): Promise<PracticeCheckResult | null> {
  const provider = process.env.AI_PROVIDER || "mock";
  const apiKey = process.env.BESTOPENAPI_API_KEY;
  const baseUrl = process.env.BESTOPENAPI_BASE_URL;
  const model = process.env.BESTOPENAPI_MODEL || "deepseek-v3.2";

  if (provider === "mock" || !apiKey || !baseUrl || !model) {
    return null;
  }

  try {
    const url = buildChatCompletionsUrl(baseUrl);
    console.log("[Practice Check API] provider:", provider);
    console.log("[Practice Check API] model:", model);
    console.log("[Practice Check API] request url:", url);

    const response = await fetch(url, {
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
            content:
              "你是高中物理化学错题陪练的答题判断老师。请只判断学生对同类训练题的答案和思路，不要直接展开完整标准答案。必须返回严格 JSON。"
          },
          {
            role: "user",
            content: buildPracticeCheckPrompt(input)
          }
        ]
      })
    });

    const text = await response.text();
    console.log("[Practice Check API] upstream status:", response.status);
    console.log("[Practice Check API] upstream response text:", text);

    if (!response.ok) {
      return null;
    }

    const content = extractAssistantContent(text);
    const json = extractJsonObject(content || text);
    return normalizeModelResult(json, input);
  } catch (error) {
    console.error("[Practice Check API] model check failed:", error);
    return null;
  }
}

function buildPracticeCheckPrompt(input: PracticeCheckInput) {
  return `请判断学生对一道同类训练题的作答情况。

原错题：
${input.originalQuestion || "未提供"}

训练题：
${input.practiceQuestion}

参考答案/评分要点：
${input.expectedAnswer}

学生答案：
${input.studentAnswer}

学生思路：
${input.studentReasoning || "未填写"}

科目：${input.subject || "未提供"}
原错因标签：${input.mistakeTags.join("、") || "未提供"}

判断要求：
1. 不只判断答案是否正确，还要判断思路是否正确。
2. 如果答案对但理由错，feedback 要明确说“答案可能蒙对了，思路还需要修正。”
3. 如果答案错，不要直接给完整答案，只指出卡点并给 nextHint。
4. 如果仍然犯了原错因，把相关标签放进 stillHasMistakeTag。
5. shouldReviewConcept 表示是否建议回看概念讲解。

只返回严格 JSON，格式如下：
{
  "success": true,
  "isCorrect": false,
  "isReasoningCorrect": false,
  "feedback": "简短反馈",
  "nextHint": "下一步提示",
  "stillHasMistakeTag": ["概念混淆"],
  "shouldReviewConcept": true
}`;
}

function heuristicCheck(input: PracticeCheckInput): PracticeCheckResult {
  const student = normalizeText(input.studentAnswer);
  const expected = normalizeText(input.expectedAnswer);
  const studentOption = extractOption(student);
  const expectedOption = extractOption(expected);
  const isCorrect = Boolean(
    student &&
      (studentOption && expectedOption
        ? studentOption === expectedOption
        : expected.includes(student) || student.includes(expected) || hasSharedImportantToken(student, expected))
  );
  const isReasoningCorrect = isCorrect && input.studentReasoning.trim().length >= 12;
  const stillHasMistakeTag = isCorrect && isReasoningCorrect ? [] : input.mistakeTags.slice(0, 2);

  return {
    success: true,
    isCorrect,
    isReasoningCorrect,
    feedback: isCorrect
      ? isReasoningCorrect
        ? "答案和思路基本正确。可以再尝试下一道变式题，确认是否真的迁移掌握。"
        : "答案可能蒙对了，思路还需要修正。请补充你为什么这样选、用了哪个公式或判断依据。"
      : "答案还不稳。先不要急着看完整解析，建议回到题干条件，重新判断考点和关键限制。",
    nextHint: isCorrect
      ? "把你的判断依据用一句话写清楚，尤其注意单位、方向或条件变化。"
      : "先圈出题目中的已知条件和问题目标，再对照原错因检查是否又犯了同类错误。",
    stillHasMistakeTag,
    shouldReviewConcept: !isCorrect || !isReasoningCorrect
  };
}

function normalizeModelResult(value: unknown, input: PracticeCheckInput): PracticeCheckResult | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as Record<string, unknown>;
  return {
    success: true,
    isCorrect: Boolean(record.isCorrect),
    isReasoningCorrect: Boolean(record.isReasoningCorrect),
    feedback: safeString(record.feedback) || "已完成判断。",
    nextHint: safeString(record.nextHint),
    stillHasMistakeTag: Array.isArray(record.stillHasMistakeTag)
      ? record.stillHasMistakeTag.map(String).filter(Boolean)
      : Boolean(record.isCorrect) && Boolean(record.isReasoningCorrect)
        ? []
        : input.mistakeTags.slice(0, 2),
    shouldReviewConcept: Boolean(record.shouldReviewConcept)
  };
}

function buildChatCompletionsUrl(baseUrl: string) {
  const cleanBaseUrl = baseUrl.replace(/\/+$/, "");

  if (cleanBaseUrl.includes("/chat/completions")) {
    return cleanBaseUrl;
  }

  if (cleanBaseUrl.endsWith("/v1")) {
    return `${cleanBaseUrl}/chat/completions`;
  }

  return `${cleanBaseUrl}/v1/chat/completions`;
}

function extractAssistantContent(responseText: string) {
  try {
    const parsed = JSON.parse(responseText) as { choices?: Array<{ message?: { content?: string } }> };
    return parsed.choices?.[0]?.message?.content || "";
  } catch {
    return responseText;
  }
}

function extractJsonObject(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  const source = fenced || text;

  try {
    return JSON.parse(source);
  } catch {
    const start = source.indexOf("{");
    const end = source.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(source.slice(start, end + 1));
    }
  }

  return null;
}

function safeString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeText(value: string) {
  return value.replace(/\s+/g, "").replace(/[。,.，；;：:]/g, "").toUpperCase();
}

function extractOption(value: string) {
  return value.match(/\b[ABCD]\b/)?.[0] || value.match(/[选答案为是]([ABCD])/i)?.[1]?.toUpperCase() || "";
}

function hasSharedImportantToken(student: string, expected: string) {
  if (student.length < 2 || expected.length < 2) {
    return false;
  }

  const tokens = student.match(/[A-Z]?\d+(?:\.\d+)?|[\u4e00-\u9fa5]{2,}/g) || [];
  return tokens.some((token) => token.length >= 2 && expected.includes(token));
}
