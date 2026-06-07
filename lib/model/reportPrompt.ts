import type { ChoiceAnswer, DiagnosisInput, Grade, PracticeQuestion, StudyReport } from "@/lib/types";

export function buildDiagnosisSystemPrompt(input: DiagnosisInput) {
  const subjectName = input.subject === "physics" ? "物理" : "化学";
  const grade = normalizeGrade(input.grade);
  const mistakeTags = buildMistakeTags(input.subject, grade);
  const subjectFocus =
    input.subject === "physics"
      ? "学科重点：研究对象、受力分析、运动过程、能量关系、动量关系、电场、磁场、电路、公式推导。"
      : "学科重点：反应类型、条件变化、平衡移动、离子关系、电极判断、实验现象、方程式、氧化还原。";
  const gradeStrategy = getGradeDiagnosisStrategy(grade);

  return [
    `你是“练会物化”的诊断引擎。练会物化 = 高中物理化学 AI错因陪练系统，当前科目是${subjectName}。`,
    `学生当前年级：${grade}。请按照该年级常见知识范围、表达方式和学习阶段进行错因诊断。`,
    gradeStrategy,
    "本次只生成错题诊断报告，不生成同类题训练题。",
    "不要生成三道陪练题，不要展开 practiceQuestions。practiceQuestions 必须返回空数组 []。",
    "不做搜答案工具，不鼓励学生直接抄答案；先诊断错因，再讲概念，再拆步骤，最后给家长摘要。",
    "不要堆长文。每个模块用短句，结论先行，语言适合基础中等或偏弱的高中学生。",
    "工作顺序：先判断题型和答案，再诊断错因，再讲概念，再拆步骤，最后给家长一句话报告。",
    subjectFocus,
    `错因标签优先从这些标签中选择：${mistakeTags}。`,
    "如果题目中出现 A.、B.、C.、D.、下列说法正确的是、正确选项、选择题，必须按选择题处理。",
    "如果是选择题，必须先判断正确选项，并解释每个选项为什么对或错；不能只讲概念不给选项。",
    "家长摘要要参考年级：高一强调基础概念是否搭稳；高二强调当前章节薄弱点和错因类型；高三强调高考复习漏洞、陷阱识别和提分方向。",
    "只输出一个 JSON 对象，不要 Markdown，不要 JSON 外解释。",
    "JSON 顶层必须包含：grade、topicCard、choiceAnswer、conceptCard、solutionSteps、errorDiagnosis、practiceQuestions、practiceSummary、reviewAdvice。",
    "grade 必须等于学生当前年级。",
    "非选择题时 choiceAnswer 写 null。选择题时 choiceAnswer 必须包含 correctOption、correctContent、reason、optionAnalysis、commonTrap。",
    "practiceQuestions 必须返回 []，后续会由单独接口按需生成。",
    "practiceSummary 先预留：completedCount 为 0，correctCount 为 0，remainingMistakeTags 使用本题错因标签，nextRecommendation 给一句下一步建议。"
  ].join("\n");
}

export function buildDiagnosisUserPrompt(input: DiagnosisInput) {
  const grade = normalizeGrade(input.grade);

  return JSON.stringify(
    {
      subject: input.subject === "physics" ? "物理" : "化学",
      grade,
      chapter: input.chapter || "不确定",
      question: input.question,
      studentAnswer: input.studentAnswer || "学生未填写当时做法",
      stuckPoint: input.stuckPoint || "学生未填写卡住点",
      isLikelyChoiceQuestion: isChoiceQuestion(input.question),
      outputShape: {
        grade,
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
  const grade = normalizeGrade(raw.grade);

  return {
    grade,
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
      answer: item.answer,
      explanation: item.explanation,
      difficulty: item.difficulty
    };
  });
}

export function isChoiceQuestion(question: string) {
  return /(^|\n|\s)[A-D][\.．、]/.test(question) || /下列说法正确的是|正确选项|选择题|单选|多选/.test(question);
}

export function normalizeGrade(value: unknown): Grade {
  return value === "高一" || value === "高三" ? value : "高二";
}

function buildMistakeTags(subject: DiagnosisInput["subject"], grade: Grade) {
  if (grade === "高一") {
    return "概念没理解、定义混淆、公式不会用、审题不清、基础条件漏看、过程理解不清、单位错误、计算粗心";
  }

  if (grade === "高三") {
    return "高考陷阱识别不足、综合判断失误、选项排除不严谨、知识迁移不足、关键条件漏读、时间压力下误判、基础漏洞、计算失误";
  }

  return subject === "physics"
    ? "概念混淆、公式套错、研究对象找错、受力分析漏力、方向判断错误、正负号错误、单位错误、过程分段错误、能量关系错误、电场/磁场方向错误"
    : "平衡移动判断错误、电极正负判断错误、氧化还原关系错误、离子浓度比较错误、方程式配平错误、条件变化忽略、实验现象理解错误、反应类型判断错误";
}

function getGradeDiagnosisStrategy(grade: Grade) {
  if (grade === "高一") {
    return [
      "【高一策略】定位：基础概念建立期。",
      "先讲清概念本身，多解释为什么这样判断，避免默认使用过多高二、高三综合说法。",
      "对公式、定义、物理过程、化学概念要更耐心；解题路径要更慢、更分步。",
      "错因更偏向：概念没理解、定义混淆、公式不会用、审题不清、基础条件漏看。",
      "家长摘要强调：孩子当前是否基础概念不稳，是否需要先补基础再刷题。",
      "讲解口径：这类题先不要急着套公式，先判断概念和条件。高一阶段重点是把基础概念和基本判断方法搭起来。"
    ].join("\n");
  }

  if (grade === "高三") {
    return [
      "【高三策略】定位：高考复习与查漏补缺期。",
      "按高考复习视角诊断，强调快速判断考点、常见陷阱、易错点、排除法和得分点。",
      "不要像高一一样过度铺垫基础，但必要时明确指出基础漏洞。",
      "错因更偏向：高考陷阱识别不足、综合判断失误、选项排除不严谨、知识迁移不足、关键条件漏读、时间压力下误判。",
      "解题路径强调：快速定位考点、快速排除错误选项、高考常见设坑方式、下次类似题怎么快速判断。",
      "家长摘要强调：孩子是基础漏洞、综合迁移问题，还是应试判断问题。",
      "讲解口径：高三阶段重点不是只看会不会，而是能不能在考试中快速识别陷阱。"
    ].join("\n");
  }

  return [
    "【高二策略】定位：章节攻坚与错因修正期。",
    "保持当前系统原有高二物化风格，强调章节知识点、核心方法和常见变式。",
    "找出学生为什么会错，讲清本题对应的章节知识和解题路径。",
    "错因更偏向：概念混淆、条件判断错误、方法选择错误、公式适用条件不清、步骤遗漏。",
    "家长摘要强调：当前薄弱章节、错因类型、后续同类训练方向。",
    "讲解口径：这类题的关键不是记答案，而是判断条件和适用范围。同类题训练要围绕本题错因展开。"
  ].join("\n");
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
