import type { ChoiceAnswer, DiagnosisInput, PracticeQuestion, StudyReport } from "@/lib/types";

const practiceShape = [
  {
    id: "basic-1",
    level: "basic",
    title: "基础巩固题",
    purpose: "比原题略低，确认核心概念是否理解",
    question: "完整题干，不要在这里给答案",
    expectedAnswer: "标准答案，隐藏字段",
    solution: "完整解析，隐藏字段",
    hintLevel1: "第一层提示，只点方向，不给答案",
    hintLevel2: "第二层提示，可以给关键关系式或关键判断",
    commonTrap: "本题最容易踩的坑",
    relatedMistakeTag: "对应原错因标签"
  },
  {
    id: "similar-1",
    level: "similar",
    title: "同难度变式题",
    purpose: "难度与原题相当，考点一致，但条件、问法、数字或情境要变化",
    question: "完整题干，不能只是原题换几个字",
    expectedAnswer: "标准答案，隐藏字段",
    solution: "完整解析，隐藏字段",
    hintLevel1: "第一层提示",
    hintLevel2: "第二层提示",
    commonTrap: "本题最容易踩的坑",
    relatedMistakeTag: "对应原错因标签"
  },
  {
    id: "trap-1",
    level: "trap",
    title: "易错陷阱题",
    purpose: "针对原错因设置陷阱，检查是否还会犯同样错误",
    question: "完整题干，陷阱要自然，不要一句话水题",
    expectedAnswer: "标准答案，隐藏字段",
    solution: "完整解析，隐藏字段",
    hintLevel1: "第一层提示",
    hintLevel2: "第二层提示",
    commonTrap: "本题最容易踩的坑",
    relatedMistakeTag: "对应原错因标签"
  }
];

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
    "不要堆长文。每个模块用短句，结论先行，语言适合基础中等或偏弱的高二学生。",
    "工作顺序：先判断题型和答案，再诊断错因，再讲概念，再拆步骤，最后生成同类题陪练和家长一句话报告。",
    subjectFocus,
    `错因标签优先从这些标签中选择：${mistakeTags}。`,
    "如果题目中出现 A.、B.、C.、D.、下列说法正确的是、正确选项、选择题，必须按选择题处理。",
    "如果是选择题，必须先判断正确选项，并解释每个选项为什么对或错；不能只讲概念不给选项。",
    "同类题陪练必须生成 3 道：基础巩固题、同难度变式题、易错陷阱题。",
    "基础巩固题难度比原错题略低，用来确认核心概念；同难度变式题与原题难度相当，考点一致但条件/问法/数字/情境变化；易错陷阱题针对原错因设置陷阱。",
    "practiceQuestions 不能生成过于简单的一句话题，不能只是把原题换几个字。",
    "practiceQuestions 的 question 字段不要直接给答案；答案和解析必须只放在 expectedAnswer 与 solution 中。",
    "只输出一个 JSON 对象，不要 Markdown，不要 JSON 外解释。",
    "JSON 顶层必须包含：topicCard、choiceAnswer、conceptCard、solutionSteps、errorDiagnosis、practiceQuestions、practiceSummary、reviewAdvice。",
    "非选择题时 choiceAnswer 写 null。选择题时 choiceAnswer 必须包含 correctOption、correctContent、reason、optionAnalysis、commonTrap。",
    "practiceQuestions 必须严格使用新版结构：id、level、title、purpose、question、expectedAnswer、solution、hintLevel1、hintLevel2、commonTrap、relatedMistakeTag。",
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
        practiceQuestions: practiceShape,
        practiceSummary: { completedCount: 0, correctCount: 0, remainingMistakeTags: ["错因标签"], nextRecommendation: "完成三道同类题后，再回看本题概念卡。" },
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
    practiceQuestions: normalizePracticeQuestions(raw.practiceQuestions || [], mistakeTags),
    practiceSummary: raw.practiceSummary || {
      completedCount: 0,
      correctCount: 0,
      remainingMistakeTags: mistakeTags,
      nextRecommendation: "先完成三道同类题陪练，再回看仍然出错的概念卡。"
    },
    reviewAdvice: {
      ...raw.reviewAdvice,
      parentSummary:
        raw.reviewAdvice?.parentSummary ||
        `本题暴露出孩子对【${raw.reviewAdvice?.weakPoint || "本题核心知识点"}】理解不稳，建议先完成 3 道同类题陪练。`
    }
  };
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

function normalizePracticeQuestions(raw: unknown[], mistakeTags: string[]): PracticeQuestion[] {
  const defaults = [
    { level: "basic" as const, title: "基础巩固题" },
    { level: "similar" as const, title: "同难度变式题" },
    { level: "trap" as const, title: "易错陷阱题" }
  ];

  return defaults.map((meta, index) => {
    const item = (raw[index] || {}) as Partial<PracticeQuestion> & { type?: string; answer?: string; hint?: string };
    return {
      id: item.id || `${meta.level}-${index + 1}`,
      level: item.level || meta.level,
      title: item.title || item.type || meta.title,
      purpose: item.purpose || (meta.level === "basic" ? "确认核心概念是否理解。" : meta.level === "similar" ? "用变式检查是否能迁移同一考点。" : "针对原错因检查是否还会踩坑。"),
      question: item.question || "请根据本题核心考点完成一道同类训练题。",
      expectedAnswer: item.expectedAnswer || item.answer || "答案待模型补充。",
      solution: item.solution || item.answer || "解析待模型补充。",
      hintLevel1: item.hintLevel1 || item.hint || "先找题干中的已知条件和核心考点。",
      hintLevel2: item.hintLevel2 || "再对照本题错因，检查是否重复犯错。",
      commonTrap: item.commonTrap || "容易重复原题中的错因。",
      relatedMistakeTag: item.relatedMistakeTag || mistakeTags[index] || mistakeTags[0] || "概念理解不稳"
    };
  });
}
