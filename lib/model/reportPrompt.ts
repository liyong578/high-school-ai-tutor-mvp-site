import type { ChoiceAnswer, DiagnosisInput, Grade, PracticeQuestion, StudyReport, Subject } from "@/lib/types";

const PHYSICS_MISTAKE_TAGS = [
  "受力分析问题",
  "公式使用问题",
  "条件提取问题",
  "模型建立问题",
  "过程分析问题",
  "单位换算问题",
  "计算失误问题",
  "概念理解问题"
] as const;

const CHEMISTRY_MISTAKE_TAGS = [
  "概念混淆",
  "方程式理解",
  "反应条件判断",
  "计算关系错误",
  "实验现象理解",
  "物质性质混淆",
  "守恒关系问题",
  "审题提取问题"
] as const;

const DIAGRAM_MISTAKE_TAGS = [
  "图形信息提取错误",
  "图表趋势理解错误",
  "装置结构理解错误",
  "坐标轴含义误读",
  "条件标注遗漏",
  "受力方向判断错误",
  "电路连接关系误读",
  "实验现象与装置关系混淆",
  "运动过程分析错误"
] as const;

export function buildDiagnosisSystemPrompt(input: DiagnosisInput) {
  const subjectName = input.subject === "physics" ? "物理" : "化学";
  const grade = normalizeGrade(input.grade);
  const isDiagramQuestion = Boolean(input.isDiagramQuestion);
  const mistakeTags = buildMistakeTags(input.subject, isDiagramQuestion);
  const subjectFocus =
    input.subject === "physics"
      ? "学科重点：研究对象、受力分析、运动过程、能量关系、动量关系、电场、磁场、电路、公式推导。"
      : "学科重点：反应类型、条件变化、平衡移动、离子关系、电极判断、实验现象、方程式、氧化还原。";
  const diagramRule = isDiagramQuestion
    ? [
        "本题学生标记为图形题。你会收到 diagram_understanding，它只是图形关键信息摘要，不是完整解析。",
        "诊断时必须结合题干文字和 diagram_understanding，但不要编造图中没有的信息；如果图形信息不确定，应提醒结合原图查看。",
        "图形类错因标签只是额外候选项，不要因为是图形题就强行选择；只有图形信息确实影响学生错误时才选择。"
      ].join("\n")
    : "本题未标记为图形题，按普通文字题流程诊断。";
  const gradeStrategy = getGradeDiagnosisStrategy(grade);

  return [
    `你是“练会物化”的诊断引擎。练会物化 = 高中物理化学 AI错因陪练智能体，当前科目是${subjectName}。`,
    `学生当前年级：${grade}。请按照该年级常见知识范围、表达方式和学习阶段进行错因诊断。`,
    gradeStrategy,
    "本次只生成错题诊断报告，不生成同类题训练题。",
    "不生成三道陪练题，practiceQuestions 必须返回空数组 []。",
    "不做搜答案工具，不鼓励学生直接抄答案；先诊断错因，再讲概念，再拆步骤，最后给家长摘要。",
    "不要堆长文。每个模块用短句，结论先行，语言适合基础中等或偏弱的高中学生。",
    subjectFocus,
    diagramRule,
    `错因类型必须严格从以下固定列表中选择 1-3 个主要标签：${mistakeTags}。`,
    "errorDiagnosis.tags 只能填写上述固定错因类型，不允许自造标签、写近义词或解释句。",
    "practiceSummary.remainingMistakeTags 必须与 errorDiagnosis.tags 保持一致。",
    "如果题目中出现 A.、B.、C.、D.、下列说法正确的是、正确选项、选择题，必须按选择题处理。",
    "如果是选择题，必须先判断正确选项，并解释每个选项为什么对或错；不能只讲概念不讲选项。",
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
  const isDiagramQuestion = Boolean(input.isDiagramQuestion);
  const diagramUnderstanding = input.diagramUnderstanding || input.diagramDescription || "";
  const allowedMistakeTags = getMistakeTagOptions(input.subject, isDiagramQuestion);

  return JSON.stringify(
    {
      subject: input.subject === "physics" ? "物理" : "化学",
      grade,
      chapter: input.chapter || "不确定",
      question: input.question,
      studentAnswer: input.studentAnswer || "学生未填写当时做法",
      stuckPoint: input.stuckPoint || "学生未填写卡住点",
      isDiagramQuestion,
      diagram_understanding: isDiagramQuestion ? diagramUnderstanding : "",
      isLikelyChoiceQuestion: isChoiceQuestion(input.question),
      allowedMistakeTags,
      mistakeTagRule: "errorDiagnosis.tags 必须从 allowedMistakeTags 中选择 1-3 个；practiceSummary.remainingMistakeTags 必须完全复用 errorDiagnosis.tags。图形题也不要强行选择图形类错因。",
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
        errorDiagnosis: { tags: [allowedMistakeTags[0]], reason: "为什么错", correctUnderstanding: "正确理解", fixMethod: "下次怎么避免" },
        practiceQuestions: [],
        practiceSummary: { completedCount: 0, correctCount: 0, remainingMistakeTags: [allowedMistakeTags[0]], nextRecommendation: "点击开始针对练习后，再完成三道同类题。" },
        reviewAdvice: { weakPoint: "本次薄弱点", nextStep: "下一步复习建议", trainingDirection: "推荐训练方向", parentSummary: "家长一句话报告" }
      }
    },
    null,
    2
  );
}

export function normalizeReport(raw: StudyReport, options?: { isDiagramQuestion?: boolean }): StudyReport {
  const grade = normalizeGrade(raw.grade);
  const subject = inferSubject(raw);
  const isDiagramQuestion = Boolean(options?.isDiagramQuestion || raw.isDiagramQuestion);
  const normalizedTags = normalizeMistakeTags(raw.errorDiagnosis?.tags, subject, isDiagramQuestion);

  return {
    grade,
    diagramDescription: raw.diagramDescription,
    diagramUnderstanding: raw.diagramUnderstanding || raw.diagramDescription,
    isDiagramQuestion,
    questionImagePreview: raw.questionImagePreview,
    diagramImagePreview: raw.diagramImagePreview,
    topicCard: raw.topicCard,
    choiceAnswer: normalizeChoiceAnswer(raw.choiceAnswer),
    conceptCard: raw.conceptCard,
    solutionSteps: raw.solutionSteps,
    errorDiagnosis: {
      ...raw.errorDiagnosis,
      tags: normalizedTags
    },
    practiceQuestions: [],
    practiceSummary: {
      ...(raw.practiceSummary || {
        completedCount: 0,
        correctCount: 0,
        nextRecommendation: "点击开始针对练习后，再完成三道同类题。"
      }),
      remainingMistakeTags: normalizedTags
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
      relatedMistakeTag: item.relatedMistakeTag || mistakeTags[index] || mistakeTags[0] || "概念理解问题",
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

function buildMistakeTags(subject: DiagnosisInput["subject"], isDiagramQuestion: boolean) {
  return getMistakeTagOptions(subject, isDiagramQuestion).join("、");
}

export function getMistakeTagOptions(subject: Subject, isDiagramQuestion = false) {
  const base = subject === "chemistry" ? [...CHEMISTRY_MISTAKE_TAGS] : [...PHYSICS_MISTAKE_TAGS];
  return isDiagramQuestion ? [...base, ...DIAGRAM_MISTAKE_TAGS] : base;
}

function inferSubject(report: StudyReport): Subject {
  return report.topicCard?.subject === "化学" ? "chemistry" : "physics";
}

function normalizeMistakeTags(tags: unknown, subject: Subject, isDiagramQuestion = false) {
  const allowed = getMistakeTagOptions(subject, isDiagramQuestion);
  const incoming = Array.isArray(tags) ? tags.map((tag) => String(tag).trim()).filter(Boolean) : [];
  const normalized = incoming
    .map((tag) => normalizeMistakeTag(tag, subject, isDiagramQuestion))
    .filter((tag): tag is string => Boolean(tag && allowed.includes(tag as never)));
  const deduped = Array.from(new Set(normalized)).slice(0, 3);

  if (deduped.length) return deduped;
  return subject === "chemistry" ? ["概念混淆"] : ["概念理解问题"];
}

function normalizeMistakeTag(tag: string, subject: Subject, isDiagramQuestion = false) {
  const allowed = getMistakeTagOptions(subject, isDiagramQuestion);
  if (allowed.includes(tag as never)) return tag;

  if (isDiagramQuestion) {
    if (/图形|图像|图示|图表|图片|示意图|读图/.test(tag)) return "图形信息提取错误";
    if (/趋势|曲线|斜率|变化|图线/.test(tag)) return "图表趋势理解错误";
    if (/装置|实验装置|仪器|结构/.test(tag)) return "装置结构理解错误";
    if (/坐标|横轴|纵轴|坐标轴|轴/.test(tag)) return "坐标轴含义误读";
    if (/标注|条件|箭头|已知|遗漏|漏看/.test(tag)) return "条件标注遗漏";
    if (/受力方向|力的方向|方向判断/.test(tag)) return "受力方向判断错误";
    if (/电路|连接|串联|并联/.test(tag)) return "电路连接关系误读";
    if (/实验现象.*装置|装置.*现象/.test(tag)) return "实验现象与装置关系混淆";
    if (/运动过程|轨迹|位移|速度图像/.test(tag)) return "运动过程分析错误";
  }

  if (subject === "physics") {
    if (/受力|力分析|漏力/.test(tag)) return "受力分析问题";
    if (/公式|套错|适用|W\s*=|E\s*=|方程/.test(tag)) return "公式使用问题";
    if (/条件|审题|题干|已知|漏看|提取/.test(tag)) return "条件提取问题";
    if (/模型|研究对象|对象|建模/.test(tag)) return "模型建立问题";
    if (/过程|分段|运动|能量|动量|方向|正负|电场|磁场/.test(tag)) return "过程分析问题";
    if (/单位|换算/.test(tag)) return "单位换算问题";
    if (/计算|粗心|算错|代入/.test(tag)) return "计算失误问题";
    return "概念理解问题";
  }

  if (/概念|混淆|理解不稳/.test(tag)) return "概念混淆";
  if (/方程|配平|离子方程/.test(tag)) return "方程式理解";
  if (/条件|温度|压强|催化|平衡|反应条件/.test(tag)) return "反应条件判断";
  if (/计算|浓度|物质的量|关系|比例|量/.test(tag)) return "计算关系错误";
  if (/实验|现象|装置/.test(tag)) return "实验现象理解";
  if (/物质性质|性质|离子|电极|氧化|还原/.test(tag)) return "物质性质混淆";
  if (/守恒|电荷|质量|元素|电子/.test(tag)) return "守恒关系问题";
  if (/审题|题干|条件|提取|漏看/.test(tag)) return "审题提取问题";
  return "概念混淆";
}

function getGradeDiagnosisStrategy(grade: Grade) {
  if (grade === "高一") {
    return "【高一策略】定位：基础概念建立期。先讲清概念本身，多解释为什么这样判断，避免默认使用过多高二、高三综合说法。";
  }

  if (grade === "高三") {
    return "【高三策略】定位：高考复习与查漏补缺期。强调快速判断考点、常见陷阱、易错点、排除法和得分点。";
  }

  return "【高二策略】定位：章节攻坚与错因修正期。强调章节知识点、核心方法和常见变式。";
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
