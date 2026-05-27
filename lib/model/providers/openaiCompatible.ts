import type { DiagnosisInput, StudyReport } from "@/lib/types";

type OpenAICompatibleOptions = {
  apiKey: string;
  baseUrl: string;
  model: string;
  providerName: string;
  jsonMode?: boolean;
};

export async function callOpenAICompatibleModel(
  input: DiagnosisInput,
  options: OpenAICompatibleOptions
): Promise<StudyReport> {
  const requestBody = {
    model: options.model,
    temperature: 0.3,
    ...(options.jsonMode === false ? {} : { response_format: { type: "json_object" } }),
    messages: [
      { role: "system", content: buildSystemPrompt(input) },
      { role: "user", content: buildUserPrompt(input) }
    ]
  };

  const response = await fetch(`${options.baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(requestBody)
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`${options.providerName} API 调用失败：${response.status} ${detail.slice(0, 240)}`);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error(`${options.providerName} API 没有返回可解析的错题诊断报告。`);
  }

  return normalizeReport(JSON.parse(content));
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
    "产品定位：不是搜答案，也不是直接喂答案，而是陪学生把错题真正练会。",
    "工作顺序必须是：先诊断错因，再讲概念，再拆步骤，最后给同类训练题和家长一句话报告。",
    "你需要模拟 6 个角色协作：知识点识别官、概念讲解官、解题教练官、错因诊断官、同类题出题官、学习报告官。",
    subjectFocus,
    `错因标签必须优先从这些标签中选择：${mistakeTags}。`,
    "AI 输出必须包含：错因标签、为什么错、正确理解、下次怎么避免、对应同类训练题。",
    "同类训练题固定 3 道：基础巩固题、变式训练题、易错陷阱题。",
    "家长一句话报告格式示例：本题暴露出孩子对【某知识点】理解不稳，建议先练 3 道某类题。",
    "面向中国高二学生，基础中等或偏弱。语言要短句、清爽、卡片式，不要堆大段文字。",
    "必须只输出 JSON，不要 Markdown，不要解释 JSON 外的内容。",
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
