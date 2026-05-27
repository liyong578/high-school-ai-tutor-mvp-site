import type { ModelProvider } from "@/lib/model/types";
import type { DiagnosisInput, StudyReport } from "@/lib/types";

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
        { role: "system", content: buildSystemPrompt(input) },
        { role: "user", content: buildUserPrompt(input) }
      ]
    };

    console.info("[BestOpenAPI] request url:", requestUrl);
    console.info("[BestOpenAPI] model:", model);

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
    console.info("[BestOpenAPI] response text:", responseText);

    if (!response.ok) {
      throw new Error("BestOpenAPI 调用失败。请检查模型是否支持 /v1/chat/completions，并在 Vercel 日志中查看上游返回详情。");
    }

    const content = extractAssistantContent(responseText);
    const report = parseReportFromText(content);

    return normalizeReport(report);
  }
};

function buildBestOpenApiUrl(baseUrl: string) {
  const normalized = baseUrl.trim().replace(/\/+$/, "");

  if (/\/chat\/completions$/i.test(normalized)) {
    return normalized;
  }

  if (/\/v1$/i.test(normalized)) {
    return `${normalized}/chat/completions`;
  }

  return `${normalized}/v1/chat/completions`;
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

function buildSystemPrompt(input: DiagnosisInput) {
  const subjectName = input.subject === "physics" ? "物理" : "化学";
  const mistakeTags =
    input.subject === "physics"
      ? "概念混淆、公式套错、研究对象找错、受力分析漏力、方向判断错误、正负号错误、单位错误、过程分段错误、能量关系错误、电场/磁场方向错误"
      : "平衡移动判断错误、电极正负判断错误、氧化还原关系错误、离子浓度比较错误、方程式配平错误、条件变化忽略、实验现象理解错误、反应类型判断错误";
  const subjectFocus =
    input.subject === "physics"
      ? "重点关注研究对象、受力分析、运动过程、能量关系、动量关系、电场、磁场、电路、公式推导。"
      : "重点关注反应类型、条件变化、平衡移动、离子关系、电极判断、实验现象、方程式、氧化还原。";

  return [
    `你是“高二物化错题陪练”的多智能体编排器，当前科目是${subjectName}。`,
    "不要直接喂答案。先诊断错因，再讲概念，再拆步骤，最后给同类训练题和家长一句话报告。",
    subjectFocus,
    `错因标签必须优先从这些标签中选择：${mistakeTags}。`,
    "同类训练题固定 3 道：基础巩固题、变式训练题、易错陷阱题。",
    "只输出一个 JSON 对象，不要 Markdown，不要解释 JSON 外的内容。",
    "JSON 顶层结构必须严格包含：topicCard、conceptCard、solutionSteps、errorDiagnosis、practiceQuestions、reviewAdvice。",
    "solutionSteps 必须包含 Step 1 找条件、Step 2 判断考点、Step 3 选择方法、Step 4 列式/推理、Step 5 总结套路。",
    "practiceQuestions 必须生成 3 道题，每道包含 type、question、hint、answer、commonTrap。",
    "reviewAdvice 必须包含 weakPoint、nextStep、trainingDirection、parentSummary。"
  ].join("\n");
}

function buildUserPrompt(input: DiagnosisInput) {
  return JSON.stringify(
    {
      subject: input.subject === "physics" ? "物理" : "化学",
      chapter: input.chapter || "不确定",
      question: input.question,
      studentAnswer: input.studentAnswer || "学生未填写当时做法",
      stuckPoint: input.stuckPoint || "学生未填写卡住点",
      outputShape: {
        topicCard: { subject: "物理或化学", chapter: "章节", knowledgePoints: ["知识点1", "知识点2"], difficulty: "基础/中等/较难" },
        conceptCard: { oneSentence: "一句话解释", lifeAnalogy: "生活类比", formulaMeaning: "公式或关系式含义", commonMistakes: ["常见误区"], examFocus: "考试怎么考" },
        solutionSteps: [
          { name: "Step 1 找条件", content: "短句" },
          { name: "Step 2 判断考点", content: "短句" },
          { name: "Step 3 选择方法", content: "短句" },
          { name: "Step 4 列式/推理", content: "短句" },
          { name: "Step 5 总结套路", content: "短句" }
        ],
        errorDiagnosis: { tags: ["错因标签"], reason: "为什么错", correctUnderstanding: "正确理解", fixMethod: "下次怎么避免" },
        practiceQuestions: [
          { type: "基础巩固题", question: "同类题", hint: "提示", answer: "答案", commonTrap: "易错点" },
          { type: "变式训练题", question: "同类题", hint: "提示", answer: "答案", commonTrap: "易错点" },
          { type: "易错陷阱题", question: "同类题", hint: "提示", answer: "答案", commonTrap: "易错点" }
        ],
        reviewAdvice: { weakPoint: "本次薄弱点", nextStep: "下一步复习建议", trainingDirection: "推荐训练方向", parentSummary: "家长一句话报告" }
      }
    },
    null,
    2
  );
}

function normalizeReport(raw: StudyReport): StudyReport {
  return {
    topicCard: raw.topicCard,
    conceptCard: raw.conceptCard,
    solutionSteps: raw.solutionSteps,
    errorDiagnosis: raw.errorDiagnosis,
    practiceQuestions: raw.practiceQuestions,
    reviewAdvice: {
      ...raw.reviewAdvice,
      parentSummary:
        raw.reviewAdvice?.parentSummary ||
        `本题暴露出孩子对【${raw.reviewAdvice?.weakPoint || "本题核心知识点"}】理解不稳，建议先做 3 道同类错题巩固。`
    }
  };
}
