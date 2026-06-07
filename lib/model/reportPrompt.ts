import type { ChoiceAnswer, DiagnosisInput, PracticeQuestion, StudyReport } from "@/lib/types";

export function buildDiagnosisSystemPrompt(input: DiagnosisInput) {
  const subjectName = input.subject === "physics" ? "物理" : "化学";
  const mistakeTags =
    input.subject === "physics"
      ? "概念混淆、公式套错、研究对象找错、受力分析漏力、方向判断错误、正负号错误、单位错误、过程分段错误、能量关系错误、电场/磁场方向错误"
      : "平衡移动判断错误、电极正负判断错误、氧化还原关系错误、离子浓度比较错误、方程式配平错误、条件变化忽略、实验现象理解错误、反应类型判断错误";
  const subjectFocus =
    input.subject === "physics"
      ? "关注研究对象、受力分析、运动过程、能量关系、动量关系、电场、磁场、电路、公式推导。"
      : "关注反应类型、条件变化、平衡移动、离子关系、电极判断、实验现象、方程式、氧化还原。";

  return [
    `你是“高二物化错题陪练”的诊断引擎，当前科目是${subjectName}。`,
    "本次只生成错题诊断报告，不生成同类题训练题。",
    "不要生成三道陪练题，不要展开 practiceQuestions。practiceQuestions 必须返回空数组 []。",
    "不要堆长文。每个模块用短句，结论先行，语言适合基础中等或偏弱的高二学生。",
    "工作顺序：先判断题型和答案，再诊断错因，再讲概念，再拆步骤，最后给家长一句话报告。",
    subjectFocus,
    `错因标签优先从这些标签中选择：${mistakeTags}。`,
    "如果题目中出现 A.、B.、C.、D.、下列说法正确的是、正确选项、选择题，必须按选择题处理。",
    "如果是选择题，必须先判断正确选项，并解释每个选项为什么对或错；不能只讲概念不给选项。",
    "只输出一个 JSON 对象，不要 Markdown，不要 JSON 外解释。",
    "JSON 顶层必须包含：topicCard、choiceAnswer、conceptCard、solutionSteps、errorDiagnosis、practiceQuestions、practiceSummary、reviewAdvice。",
    "非选择题时 choiceAnswer 写 null。选择题时 choiceAnswer 必须包含 correctOption、correctContent、reason、optionAnalysis、commonTrap。",
    "practiceQuestions 必须返回 []，后续会由单独接口按需生成。",
    "practiceSummary 先预留：completedCount 为 0，correctCount 为 0，remainingMistakeTags 使用本题错因标签，nextRecommendation 给一句下一步建议。"
  ].join("\n");
}

export function buildDiagnosisUserPrompt(input: DiagnosisInput) {
  return JSON.stringify(
    {
      subject: input.subject === "physics" ? "物理" : "化学",
      chapter: input.chapter || "不确定",
      question: input.question,
      studentAnswer: input.studentAnswer || "学生未填写当时做法",
      stuckPoint: input.stuckPoint || "学生未填写卡住点",
      isLikelyChoiceQuestion: isChoiceQuestion(input.question),
      outputShape: {
        topicCard: { subject: "物理或化学", chapter: "章节", knowledgePoints: ["知识点1", "知识点2"], difficulty: "基础/中等/较难" },
        choiceAnswer: {
          correctOption: "A/B/C/D/不确定",
          correctContent: "正确选项对应内容；非选择题为 null",
          reason: "为什么选它，控制在 2-4 句",
          optionAnalysis: { A: "A 对或错的简短理由", B: "B 对或错的简短理由", C: "C 对或错的简短理由", D: "D 对或错的简短理由" },
          commonTrap: "最容易误选的选项和原因"
        },
        conceptCard: { oneSentence: "一句话解释", lifeAnalogy: "生活类比", formulaMeaning: "公式或关系式含义", commonMistakes: ["常见误区"], examFocus: "考试怎么考" },
        solutionSteps: [
          { name: "Step 1 找条件", content: "短句" },
          { name: "Step 2 判断考点", content: "短句" },
          { name: "Step 3 选择方法", content: "短句" },
          { name: "Step 4 列式/推理", content: "短句" },
          { name: "Step 5 总结套路", content: "短句" }
        ],
        errorDiagnosis: { tags: ["错因标签"], reason: "为什么错", correctUnderstanding: "正确理解", fixMethod: "下次怎么避免" },
        practiceQuestions: [],
        practiceSummary: { completedCount: 0, correctCount: 0, remainingMistakeTags: ["错因标签"], nextRecommendation: "点击开始针对练习后，再完成三道同类题。" },
        reviewAdvice: { weakPoint: "本次薄弱点", nextStep: "下一步复习建议", trainingDirection: "推荐训练方向", parentSummary: "家长一句话报告" }
      }
    },
    null,
    2
  );
}

export function normalizeReport(raw: StudyReport): StudyReport {
  const mistakeTags = raw.errorDiagnosis?.tags || [];

  return {
    topicCard: raw.topicCard,
    choiceAnswer: normalizeChoiceAnswer(raw.choiceAnswer),
    conceptCard: raw.conceptCard,
    solutionSteps: raw.solutionSteps,
    errorDiagnosis: raw.errorDiagnosis,
    practiceQuestions: [],
    practiceSummary: raw.practiceSummary || {
      completedCount: 0,
      correctCount: 0,
      remainingMistakeTags: mistakeTags,
      nextRecommendation: "点击开始针对练习后，再完成三道同类题。"
    },
    reviewAdvice: {
      ...raw.reviewAdvice,
      parentSummary:
        raw.reviewAdvice?.parentSummary ||
        `本题暴露出孩子对【${raw.reviewAdvice?.weakPoint || "本题核心知识点"}】理解不稳，建议先回看错因和概念，再生成三道同类题练习。`
    }
  };
}

export function normalizePracticeQuestions(raw: unknown[], mistakeTags: string[]): PracticeQuestion[] {
  const defaults = [
    { level: "basic" as const, title: "基础巩固题" },
    { level: "similar" as const, title: "同难度变式题" },
    { level: "trap" as const, title: "易错陷阱题" }
  ];

  return defaults.map((meta, index) => {
    const item = (raw[index] || {}) as Partial<PracticeQuestion> & { type?: string; answer?: string; explanation?: string; hint?: string; difficulty?: string };
    return {
      id: item.id || `${meta.level}-${index + 1}`,
      level: item.level || meta.level,
      title: item.title || item.type || meta.title,
      purpose: item.purpose || (meta.level === "basic" ? "确认核心概念是否理解。" : meta.level === "similar" ? "用变式检查是否能迁移同一考点。" : "针对原错因检查是否还会踩坑。"),
      question: item.question || "请根据本题核心考点完成一道同类训练题。",
      expectedAnswer: item.expectedAnswer || item.answer || "答案待补充。",
      solution: item.solution || item.explanation || item.answer || "解析待补充。",
      hintLevel1: item.hintLevel1 || item.hint || "先找题干中的已知条件和核心考点。",
      hintLevel2: item.hintLevel2 || "再对照本题错因，检查是否重复犯错。",
      commonTrap: item.commonTrap || "容易重复原题中的错因。",
      relatedMistakeTag: item.relatedMistakeTag || mistakeTags[index] || mistakeTags[0] || "概念理解不稳",
      hint: item.hint,
      answer: item.answer
    };
  });
}

export function isChoiceQuestion(question: string) {
  return /(^|\n|\s)[A-D][\.．、]/.test(question) || /下列说法正确的是|正确选项|选择题|单选|多选/.test(question);
}

function normalizeChoiceAnswer(choiceAnswer: StudyReport["choiceAnswer"]): ChoiceAnswer | null {
  if (!choiceAnswer || !choiceAnswer.correctOption) {
    return null;
  }

  return {
    correctOption: choiceAnswer.correctOption,
    correctContent: choiceAnswer.correctContent || "不确定",
    reason: choiceAnswer.reason || "模型未说明原因。",
    optionAnalysis: {
      A: choiceAnswer.optionAnalysis?.A || "题目未给出该选项。",
      B: choiceAnswer.optionAnalysis?.B || "题目未给出该选项。",
      C: choiceAnswer.optionAnalysis?.C || "题目未给出该选项。",
      D: choiceAnswer.optionAnalysis?.D || "题目未给出该选项。"
    },
    commonTrap: choiceAnswer.commonTrap || "注意不要只凭关键词选项，要回到题干条件判断。"
  };
}
