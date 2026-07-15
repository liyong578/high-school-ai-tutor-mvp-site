import type { ChoiceAnswer, ChoiceJudgement, DiagnosisInput, StudyReport } from "@/lib/types";
import { getMistakeTagOptions, normalizeGrade, normalizeReport } from "@/lib/model/reportPrompt";

export type DiagnosisTaskName =
  | "compact_report"
  | "diagnosis_core"
  | "student_report"
  | "parent_training_report"
  | "legacy_report";

export type DiagnosisTaskSpec = {
  name: DiagnosisTaskName;
  systemPrompt: string;
  userPrompt: string;
  maxTokens: number;
  timeoutMs: number;
  retries: number;
  totalBudgetMs?: number;
};

export type DiagnosisTaskRunner = (task: DiagnosisTaskSpec) => Promise<string>;

type StemRequirement = "选择正确项" | "选择不正确项" | "选择错误项" | "求解" | "其他";
type QuestionType = "single_choice" | "multiple_choice" | "calculation" | "explanation" | "unknown";
type OptionKey = "A" | "B" | "C" | "D";

type OptionJudgement = {
  judgement: ChoiceJudgement;
  reason: string;
};

type DiagnosisCore = {
  subject: "物理" | "化学";
  grade: string;
  questionType: QuestionType;
  stemRequirement: StemRequirement;
  finalAnswer: string;
  finalAnswerText: string;
  optionJudgements: Record<OptionKey, OptionJudgement>;
  knowledgePoints: string[];
  mistakeTypes: string[];
  commonMistake: string;
  consistencyStatus: "consistent" | "inconsistent";
};

type StudentReportModule = {
  topicCard?: StudyReport["topicCard"];
  conceptCard?: StudyReport["conceptCard"];
  solutionSteps?: StudyReport["solutionSteps"];
  errorDiagnosis?: StudyReport["errorDiagnosis"];
};

type ParentReportModule = {
  reviewAdvice?: StudyReport["reviewAdvice"];
};

const OPTIONS: OptionKey[] = ["A", "B", "C", "D"];
const CONSISTENCY_WARNING = "本题诊断结果存在不一致，请重新诊断。";

export async function runDiagnosisPipeline(
  input: DiagnosisInput,
  runTask: DiagnosisTaskRunner
): Promise<StudyReport> {
  const startedAt = Date.now();
  const modelStartedAt = Date.now();
  const reportText = await runTask(buildCompactReportTask(input));
  const modelCallMs = Date.now() - modelStartedAt;
  const raw = safelyParseTaskJson(reportText);
  const core = normalizeDiagnosisCore(raw, input);
  let studentModule = normalizeStudentModule(raw, input, core);
  let parentModule = normalizeParentModule(raw, core);

  if (containsConflictingAnswer(studentModule, core)) {
    console.warn("[Diagnosis Pipeline] compact student content conflicts with core; using local fallback");
    studentModule = buildStudentFallback(input, core);
  }

  if (containsConflictingAnswer(parentModule, core)) {
    console.warn("[Diagnosis Pipeline] compact parent content conflicts with core; using local fallback");
    parentModule = buildParentFallback(core);
  }

  const mergeStartedAt = Date.now();
  const report = mergeReport(input, core, studentModule, parentModule);
  const normalized = normalizeReport(report, { isDiagramQuestion: Boolean(input.isDiagramQuestion) });
  const finalReport = enforceFinalConsistency(normalized, core);

  console.info("[Diagnosis Pipeline] mode: compact_single_call");
  console.info("[Diagnosis Pipeline] compactModelCallMs:", modelCallMs);
  console.info("[Diagnosis Pipeline] questionType:", core.questionType);
  console.info("[Diagnosis Pipeline] finalAnswer:", core.finalAnswer);
  console.info("[Diagnosis Pipeline] consistencyStatus:", core.consistencyStatus);
  console.info("[Diagnosis Pipeline] finalMergeCheckMs:", Date.now() - mergeStartedAt);
  console.info("[Diagnosis Pipeline] pipelineTotalMs:", Date.now() - startedAt);

  return finalReport;
}

function buildCompactReportTask(input: DiagnosisInput): DiagnosisTaskSpec {
  const grade = normalizeGrade(input.grade);
  const subject = input.subject === "chemistry" ? "化学" : "物理";
  const allowedMistakeTags = getMistakeTagOptions(input.subject, Boolean(input.isDiagramQuestion));

  return {
    name: "compact_report",
    maxTokens: 3000,
    timeoutMs: 20000,
    totalBudgetMs: 30000,
    retries: 0,
    systemPrompt: [
      "你是高中物理化学错题诊断引擎。一次生成紧凑、结构化的完整诊断事实和短报告。",
      "选择题必须先识别题干要求，再逐项判断 A/B/C/D，最后根据题干要求和逐项判断推出 final_answer。",
      "final_answer 不能从 common_mistake、易错提醒或其他自由文本中猜测。",
      "所有模块必须复用同一答案和同一组选项判断，不允许前后矛盾。",
      "错因分析结论先行但要讲清真正错误入口，解题步骤保持 4-6 步，家长摘要 2-3 句话。",
      "不生成同类题，不写百科式长文，不写无关鼓励。",
      "公式使用 LaTeX。只输出一个 JSON 对象，不要 Markdown，不要额外解释。"
    ].join("\n"),
    userPrompt: JSON.stringify({
      subject,
      grade,
      chapter: input.chapter || "不确定",
      question: input.question,
      student_answer: input.studentAnswer || "未填写",
      stuck_point: input.stuckPoint || "未填写",
      is_diagram_question: Boolean(input.isDiagramQuestion),
      diagram_understanding: input.isDiagramQuestion
        ? input.diagramUnderstanding || input.diagramDescription || ""
        : "",
      allowed_mistake_types: allowedMistakeTags,
      output_shape: {
        subject,
        grade,
        question_type: "single_choice / multiple_choice / calculation / explanation / unknown",
        stem_requirement: "选择正确项 / 选择不正确项 / 选择错误项 / 求解 / 其他",
        option_judgements: {
          A: { judgement: "correct / incorrect / unknown", reason: "1-2 句明确理由" },
          B: { judgement: "correct / incorrect / unknown", reason: "1-2 句明确理由" },
          C: { judgement: "correct / incorrect / unknown", reason: "1-2 句明确理由" },
          D: { judgement: "correct / incorrect / unknown", reason: "1-2 句明确理由" }
        },
        final_answer: "选择题只写选项字母；非选择题写关键结论",
        final_answer_text: "最终答案内容或关键结论",
        knowledge_points: ["3-5 个短项"],
        mistake_types: ["从 allowed_mistake_types 中选择 1-3 个"],
        common_mistake: "最易误选项或常见错误及原因",
        consistency_status: "consistent / inconsistent",
        topicCard: {
          subject,
          chapter: "章节",
          knowledgePoints: ["与 knowledge_points 一致"],
          difficulty: "基础/中等/较难"
        },
        conceptCard: {
          oneSentence: "一句话核心理解",
          lifeAnalogy: "一句简短类比或直接解释",
          formulaMeaning: "公式或关系含义",
          commonMistakes: ["2-3 条短提醒"],
          examFocus: "考试重点"
        },
        solutionSteps: [
          { name: "Step 1", content: "短句" },
          { name: "Step 2", content: "短句" },
          { name: "Step 3", content: "短句" },
          { name: "Step 4", content: "短句" }
        ],
        errorDiagnosis: {
          tags: ["与 mistake_types 完全一致"],
          reason: "为什么会错，150 字以内",
          correctUnderstanding: "正确理解",
          fixMethod: "下次怎么避免"
        },
        reviewAdvice: {
          weakPoint: "薄弱点",
          nextStep: "下一步建议",
          trainingDirection: "训练方向",
          parentSummary: "家长摘要，2-3 句话"
        },
        practiceQuestions: []
      }
    })
  };
}

function safelyParseTaskJson(text: string): Record<string, unknown> {
  try {
    return parseJsonObject<Record<string, unknown>>(text);
  } catch (error) {
    console.warn("[Diagnosis Pipeline] compact JSON parse failed; using local report fallback", error);
    return {};
  }
}

function buildCoreTask(input: DiagnosisInput): DiagnosisTaskSpec {
  const grade = normalizeGrade(input.grade);
  const subject = input.subject === "chemistry" ? "化学" : "物理";
  const allowedMistakeTags = getMistakeTagOptions(input.subject, Boolean(input.isDiagramQuestion));

  return {
    name: "diagnosis_core",
    maxTokens: 1800,
    timeoutMs: 22000,
    retries: 1,
    systemPrompt: [
      "你是高中物理化学错题诊断的主控分析器，只确定核心事实，不写长篇报告。",
      "选择题必须先识别题干要求，再逐项判断 A/B/C/D，最后根据题干要求和逐项判断推出 final_answer。",
      "final_answer 不能从 common_mistake、易错提醒或自由文本中猜测。",
      "不确定时使用 unknown 或“不确定”，不得编造。",
      "只输出一个 JSON 对象，不要 Markdown，不要额外解释。"
    ].join("\n"),
    userPrompt: JSON.stringify({
      subject,
      grade,
      question: input.question,
      student_answer: input.studentAnswer || "未填写",
      stuck_point: input.stuckPoint || "未填写",
      is_diagram_question: Boolean(input.isDiagramQuestion),
      diagram_understanding: input.isDiagramQuestion
        ? input.diagramUnderstanding || input.diagramDescription || ""
        : "",
      allowed_mistake_types: allowedMistakeTags,
      output_shape: {
        subject,
        grade,
        question_type: "single_choice / multiple_choice / calculation / explanation / unknown",
        stem_requirement: "选择正确项 / 选择不正确项 / 选择错误项 / 求解 / 其他",
        option_judgements: {
          A: { judgement: "correct / incorrect / unknown", reason: "一句短理由" },
          B: { judgement: "correct / incorrect / unknown", reason: "一句短理由" },
          C: { judgement: "correct / incorrect / unknown", reason: "一句短理由" },
          D: { judgement: "correct / incorrect / unknown", reason: "一句短理由" }
        },
        final_answer: "最终答案；选择题仅写选项字母，非选择题写关键结论",
        final_answer_text: "最终答案对应内容或关键结论",
        knowledge_points: ["核心知识点，3-5 个短项"],
        mistake_types: ["只能从 allowed_mistake_types 中选择 1-3 个"],
        common_mistake: "最易误选项或常见错误及原因",
        consistency_status: "consistent / inconsistent"
      }
    })
  };
}

function buildStudentTask(input: DiagnosisInput, core: DiagnosisCore): DiagnosisTaskSpec {
  return {
    name: "student_report",
    maxTokens: 1800,
    timeoutMs: 24000,
    retries: 1,
    systemPrompt: [
      "你负责生成学生诊断模块，diagnosis_core 是唯一事实来源。",
      "不允许重新判断或修改 final_answer、option_judgements、mistake_types。",
      "不要生成家长摘要，不要生成同类题，不要写无关鼓励性长文。",
      "错因分析控制在 150 字以内，解题步骤 4-6 步，每步使用短句。",
      "公式使用 LaTeX。只输出 JSON，不要 Markdown。"
    ].join("\n"),
    userPrompt: JSON.stringify({
      subject: core.subject,
      grade: core.grade,
      question: input.question,
      student_answer: input.studentAnswer || "未填写",
      stuck_point: input.stuckPoint || "未填写",
      diagram_understanding: input.isDiagramQuestion
        ? input.diagramUnderstanding || input.diagramDescription || ""
        : "",
      diagnosis_core: serializeCore(core),
      output_shape: {
        topicCard: {
          subject: core.subject,
          chapter: "章节",
          knowledgePoints: core.knowledgePoints,
          difficulty: "基础/中等/较难"
        },
        conceptCard: {
          oneSentence: "一句话核心理解",
          lifeAnalogy: "简短类比，无合适类比时写直接解释",
          formulaMeaning: "公式或关系含义",
          commonMistakes: ["2-3 条易错提醒"],
          examFocus: "考试重点"
        },
        solutionSteps: [
          { name: "Step 1", content: "短句" },
          { name: "Step 2", content: "短句" },
          { name: "Step 3", content: "短句" },
          { name: "Step 4", content: "短句" }
        ],
        errorDiagnosis: {
          tags: core.mistakeTypes,
          reason: "为什么会错，150 字以内",
          correctUnderstanding: "正确理解",
          fixMethod: "下次怎么避免"
        }
      }
    })
  };
}

function buildParentTask(input: DiagnosisInput, core: DiagnosisCore): DiagnosisTaskSpec {
  return {
    name: "parent_training_report",
    maxTokens: 700,
    timeoutMs: 18000,
    retries: 1,
    systemPrompt: [
      "你负责生成家长与训练建议模块，diagnosis_core 是唯一事实来源。",
      "不允许重新判断或修改答案、选项正误和错因标签。",
      "家长摘要 2-3 句话，训练建议 2-3 条，内容简短具体。",
      "不要生成同类题。只输出 JSON，不要 Markdown。"
    ].join("\n"),
    userPrompt: JSON.stringify({
      subject: core.subject,
      grade: core.grade,
      question_summary: input.question.slice(0, 500),
      diagnosis_core: serializeCore(core),
      output_shape: {
        reviewAdvice: {
          weakPoint: "本次薄弱点",
          nextStep: "下一步学习建议",
          trainingDirection: "推荐训练方向",
          parentSummary: "家长摘要，2-3 句话"
        }
      }
    })
  };
}

function normalizeDiagnosisCore(raw: Record<string, unknown>, input: DiagnosisInput): DiagnosisCore {
  const subject = input.subject === "chemistry" ? "化学" : "物理";
  const grade = normalizeGrade(input.grade);
  const questionType = normalizeQuestionType(readValue(raw, "question_type", "questionType"), input.question);
  const stemRequirement = normalizeStemRequirement(readValue(raw, "stem_requirement", "stemRequirement"), input.question);
  const rawOptionJudgements = readRecord(raw, "option_judgements", "optionJudgements");
  const optionJudgements = buildOptionJudgements(rawOptionJudgements);
  const rawFinalAnswer = normalizeFinalAnswer(readString(raw, "final_answer", "finalAnswer"), questionType);
  const derivedAnswer = deriveChoiceAnswer(optionJudgements, stemRequirement, questionType);
  const isChoice = questionType === "single_choice" || questionType === "multiple_choice";
  const finalAnswer = isChoice ? chooseValidatedChoiceAnswer(rawFinalAnswer, derivedAnswer, optionJudgements, stemRequirement) : rawFinalAnswer;
  const answerWasCorrected = Boolean(isChoice && rawFinalAnswer && finalAnswer && rawFinalAnswer !== finalAnswer);
  const selectedAnswerReason = normalizeAnswerLetters(finalAnswer)
    .map((option) => optionJudgements[option].reason)
    .filter(Boolean)
    .join("；");
  const finalAnswerText = answerWasCorrected
    ? selectedAnswerReason || finalAnswer
    : readString(raw, "final_answer_text", "finalAnswerText") || selectedAnswerReason || finalAnswer;
  const allowedTags = getMistakeTagOptions(input.subject, Boolean(input.isDiagramQuestion));
  const mistakeTypes = normalizeStringArray(readValue(raw, "mistake_types", "mistakeTypes"))
    .filter((tag) => allowedTags.includes(tag as never))
    .slice(0, 3);
  const knowledgePoints = normalizeStringArray(readValue(raw, "knowledge_points", "knowledgePoints")).slice(0, 5);
  const rawConsistency = readString(raw, "consistency_status", "consistencyStatus");
  const consistent = !isChoice || (
    finalAnswer !== "不确定" &&
    choiceAnswerMatchesJudgements(finalAnswer, optionJudgements, stemRequirement)
  );

  if (rawConsistency === "inconsistent" && consistent) {
    console.info("[Diagnosis Pipeline] local validation resolved model inconsistency");
  }

  if (isChoice && rawFinalAnswer && derivedAnswer && rawFinalAnswer !== derivedAnswer) {
    console.warn("[Diagnosis Pipeline] core final answer corrected from option judgements:", rawFinalAnswer, "->", derivedAnswer);
  }

  return {
    subject,
    grade,
    questionType,
    stemRequirement,
    finalAnswer: finalAnswer || (isChoice ? "不确定" : "未明确"),
    finalAnswerText,
    optionJudgements,
    knowledgePoints: knowledgePoints.length ? knowledgePoints : ["本题核心知识点"],
    mistakeTypes: mistakeTypes.length ? mistakeTypes : [input.subject === "chemistry" ? "概念混淆" : "概念理解问题"],
    commonMistake: readString(raw, "common_mistake", "commonMistake") || "容易忽略题干条件和适用范围。",
    consistencyStatus: consistent ? "consistent" : "inconsistent"
  };
}

function buildOptionJudgements(raw: Record<string, unknown>): Record<OptionKey, OptionJudgement> {
  return {
    A: normalizeOptionJudgement(raw.A),
    B: normalizeOptionJudgement(raw.B),
    C: normalizeOptionJudgement(raw.C),
    D: normalizeOptionJudgement(raw.D)
  };
}

function normalizeOptionJudgement(value: unknown): OptionJudgement {
  if (!value || typeof value !== "object") {
    return { judgement: "unknown", reason: "未识别到该选项。" };
  }

  const record = value as Record<string, unknown>;
  const rawJudgement = String(record.judgement || record.status || "").toLowerCase();
  const judgement: ChoiceJudgement =
    rawJudgement === "correct" || rawJudgement === "正确"
      ? "correct"
      : rawJudgement === "incorrect" || rawJudgement === "错误" || rawJudgement === "不正确"
        ? "incorrect"
        : "unknown";

  return {
    judgement,
    reason: typeof record.reason === "string" && record.reason.trim()
      ? record.reason.trim()
      : "未提供判断理由。"
  };
}

function normalizeStudentModule(
  raw: Record<string, unknown>,
  input: DiagnosisInput,
  core: DiagnosisCore
): StudentReportModule {
  const topic = readRecord(raw, "topicCard", "topic_card");
  const concept = readRecord(raw, "conceptCard", "concept_card");
  const error = readRecord(raw, "errorDiagnosis", "error_diagnosis");
  const stepsValue = readValue(raw, "solutionSteps", "solution_steps");
  const steps = Array.isArray(stepsValue)
    ? stepsValue.map((item, index) => normalizeStep(item, index)).filter(Boolean) as StudyReport["solutionSteps"]
    : [];

  return {
    topicCard: {
      subject: core.subject,
      chapter: safeText(topic.chapter, input.chapter || "自动识别"),
      knowledgePoints: core.knowledgePoints,
      difficulty: safeText(topic.difficulty, "中等")
    },
    conceptCard: {
      oneSentence: safeText(concept.oneSentence || concept.one_sentence, "先根据题干条件确定核心概念和适用关系。"),
      lifeAnalogy: safeText(concept.lifeAnalogy || concept.life_analogy, "先看清条件，再选择对应方法。"),
      formulaMeaning: safeText(concept.formulaMeaning || concept.formula_meaning, "公式必须在适用条件成立时使用。"),
      commonMistakes: normalizeStringArray(concept.commonMistakes || concept.common_mistakes).slice(0, 3),
      examFocus: safeText(concept.examFocus || concept.exam_focus, "重点考查条件提取和方法选择。")
    },
    solutionSteps: steps.length ? steps.slice(0, 6) : buildStudentFallback(input, core).solutionSteps,
    errorDiagnosis: {
      tags: core.mistakeTypes,
      reason: limitText(safeText(error.reason, "本题的主要问题是没有把题干条件与核心概念准确对应。"), 180),
      correctUnderstanding: limitText(safeText(error.correctUnderstanding || error.correct_understanding, "先确定题干要求和条件，再进行判断或计算。"), 180),
      fixMethod: limitText(safeText(error.fixMethod || error.fix_method, "下次先圈出条件和问法，再逐步判断。"), 180)
    }
  };
}

function normalizeParentModule(raw: Record<string, unknown>, core: DiagnosisCore): ParentReportModule {
  const review = readRecord(raw, "reviewAdvice", "review_advice");

  return {
    reviewAdvice: {
      weakPoint: limitText(safeText(review.weakPoint || review.weak_point, core.mistakeTypes.join("、")), 100),
      nextStep: limitText(safeText(review.nextStep || review.next_step, "先回看本题错因，再完成针对练习。"), 160),
      trainingDirection: limitText(safeText(review.trainingDirection || review.training_direction, `围绕${core.knowledgePoints.join("、")}进行针对训练。`), 160),
      parentSummary: limitText(safeText(review.parentSummary || review.parent_summary, `本题暴露出孩子在${core.mistakeTypes.join("、")}方面还不够稳定，建议先理解本题错因，再进行同类训练。`), 220)
    }
  };
}

function buildStudentFallback(input: DiagnosisInput, core: DiagnosisCore): StudentReportModule {
  return {
    topicCard: {
      subject: core.subject,
      chapter: input.chapter && input.chapter !== "不确定" ? input.chapter : "自动识别",
      knowledgePoints: core.knowledgePoints,
      difficulty: "中等"
    },
    conceptCard: {
      oneSentence: "先准确提取题干条件，再选择对应概念、公式或判断方法。",
      lifeAnalogy: "像按规则检查清单一样，先确认条件，再得出结论。",
      formulaMeaning: "本题关系式必须结合题干条件和适用范围使用。",
      commonMistakes: ["只看关键词就下结论", "忽略限制条件"],
      examFocus: "重点考查条件提取、概念理解和过程判断。"
    },
    solutionSteps: [
      { name: "Step 1 找要求", content: `先确认题目要求：${core.stemRequirement}。` },
      { name: "Step 2 圈条件", content: "整理题干中的已知条件、方向、关系和限制。" },
      { name: "Step 3 定考点", content: `本题核心知识点是${core.knowledgePoints.join("、")}。` },
      { name: "Step 4 推理", content: core.questionType.includes("choice") ? "按照题干要求逐项判断，不从易错项反推答案。" : "根据条件列出关系并逐步求解。" },
      { name: "Step 5 检查", content: "核对结论是否满足题干要求和所有条件。" }
    ],
    errorDiagnosis: {
      tags: core.mistakeTypes,
      reason: "本题的主要错误入口在条件提取、概念对应或过程判断上，需要按步骤重新核对。",
      correctUnderstanding: core.questionType.includes("choice")
        ? `应根据逐项判断得到最终答案${core.finalAnswer}，易错项不能覆盖最终答案。`
        : core.finalAnswerText,
      fixMethod: "下次先标出题干要求和限制条件，再进行判断或计算。"
    }
  };
}

function buildParentFallback(core: DiagnosisCore): ParentReportModule {
  return {
    reviewAdvice: {
      weakPoint: core.mistakeTypes.join("、"),
      nextStep: "先回看本题错因和解题步骤，再完成三道针对练习。",
      trainingDirection: `围绕${core.knowledgePoints.join("、")}进行条件判断和同类变式训练。`,
      parentSummary: `本题暴露出孩子在${core.mistakeTypes.join("、")}方面还不够稳定。建议先看懂本题的错误入口，再通过同类题检查是否真正掌握。`
    }
  };
}

function mergeReport(
  input: DiagnosisInput,
  core: DiagnosisCore,
  student: StudentReportModule,
  parent: ParentReportModule
): StudyReport {
  const fallbackStudent = buildStudentFallback(input, core);
  const fallbackParent = buildParentFallback(core);

  return {
    grade: normalizeGrade(input.grade),
    isDiagramQuestion: Boolean(input.isDiagramQuestion),
    diagramDescription: input.diagramDescription,
    diagramUnderstanding: input.diagramUnderstanding || input.diagramDescription,
    topicCard: student.topicCard || fallbackStudent.topicCard!,
    choiceAnswer: buildChoiceAnswer(core),
    conceptCard: student.conceptCard || fallbackStudent.conceptCard!,
    solutionSteps: student.solutionSteps || fallbackStudent.solutionSteps!,
    errorDiagnosis: student.errorDiagnosis || fallbackStudent.errorDiagnosis!,
    practiceQuestions: [],
    practiceSummary: {
      completedCount: 0,
      correctCount: 0,
      remainingMistakeTags: core.mistakeTypes,
      nextRecommendation: "点击开始针对练习后，再完成三道同类题。"
    },
    reviewAdvice: parent.reviewAdvice || fallbackParent.reviewAdvice!
  };
}

function buildChoiceAnswer(core: DiagnosisCore): ChoiceAnswer | null {
  if (core.questionType !== "single_choice" && core.questionType !== "multiple_choice") return null;

  const optionAnalysis = {
    A: formatOptionAnalysis(core.optionJudgements.A),
    B: formatOptionAnalysis(core.optionJudgements.B),
    C: formatOptionAnalysis(core.optionJudgements.C),
    D: formatOptionAnalysis(core.optionJudgements.D)
  };
  const selectedReasons = normalizeAnswerLetters(core.finalAnswer)
    .map((option) => core.optionJudgements[option].reason)
    .filter(Boolean);

  return {
    questionType: core.questionType,
    stemRequirement: core.stemRequirement === "求解" ? "其他" : core.stemRequirement,
    finalAnswer: core.finalAnswer,
    optionJudgements: core.optionJudgements,
    commonMistake: core.commonMistake,
    consistencyWarning: core.consistencyStatus === "consistent" ? "" : CONSISTENCY_WARNING,
    correctOption: core.consistencyStatus === "consistent" ? core.finalAnswer : "不确定",
    correctContent: core.consistencyStatus === "consistent" ? core.finalAnswerText : CONSISTENCY_WARNING,
    reason: core.consistencyStatus === "consistent"
      ? selectedReasons.join("；") || `本题最终答案为 ${core.finalAnswer}。`
      : CONSISTENCY_WARNING,
    optionAnalysis,
    commonTrap: core.commonMistake
  };
}

function enforceFinalConsistency(report: StudyReport, core: DiagnosisCore): StudyReport {
  if (!report.choiceAnswer) return report;

  const consistent =
    core.consistencyStatus === "consistent" &&
    choiceAnswerMatchesJudgements(core.finalAnswer, core.optionJudgements, core.stemRequirement);

  if (!consistent) {
    return {
      ...report,
      choiceAnswer: {
        ...report.choiceAnswer,
        finalAnswer: "不确定",
        correctOption: "不确定",
        correctContent: CONSISTENCY_WARNING,
        reason: CONSISTENCY_WARNING,
        consistencyWarning: CONSISTENCY_WARNING,
        commonMistake: core.commonMistake,
        commonTrap: core.commonMistake
      }
    };
  }

  return {
    ...report,
    choiceAnswer: {
      ...report.choiceAnswer,
      finalAnswer: core.finalAnswer,
      correctOption: core.finalAnswer,
      optionJudgements: core.optionJudgements,
      commonMistake: core.commonMistake,
      commonTrap: core.commonMistake,
      consistencyWarning: ""
    }
  };
}

function deriveChoiceAnswer(
  judgements: Record<OptionKey, OptionJudgement>,
  requirement: StemRequirement,
  questionType: QuestionType
) {
  if (questionType !== "single_choice" && questionType !== "multiple_choice") return "";
  const expected = requirement === "选择不正确项" || requirement === "选择错误项" ? "incorrect" : "correct";
  const candidates = OPTIONS.filter((option) => judgements[option].judgement === expected);
  if (questionType === "single_choice") return candidates.length === 1 ? candidates[0] : "";
  return candidates.length ? candidates.join("") : "";
}

function chooseValidatedChoiceAnswer(
  rawAnswer: string,
  derivedAnswer: string,
  judgements: Record<OptionKey, OptionJudgement>,
  requirement: StemRequirement
) {
  if (derivedAnswer) return derivedAnswer;
  if (rawAnswer && choiceAnswerMatchesJudgements(rawAnswer, judgements, requirement)) return rawAnswer;
  return "不确定";
}

function choiceAnswerMatchesJudgements(
  answer: string,
  judgements: Record<OptionKey, OptionJudgement>,
  requirement: StemRequirement
) {
  const options = normalizeAnswerLetters(answer);
  if (!options.length) return false;
  const expected = requirement === "选择不正确项" || requirement === "选择错误项" ? "incorrect" : "correct";
  return options.every((option) => judgements[option].judgement === expected);
}

function containsConflictingAnswer(module: unknown, core: DiagnosisCore) {
  if (core.questionType !== "single_choice" && core.questionType !== "multiple_choice") return false;
  if (core.finalAnswer === "不确定") return false;

  const text = JSON.stringify(module);
  const matches = text.match(/(?:正确答案|最终答案|应选|答案为|选择)\s*[：:是为]?\s*([A-D]{1,4})/gi) || [];

  return matches.some((match) => {
    const detected = normalizeFinalAnswer(match, core.questionType);
    return detected && detected !== core.finalAnswer;
  });
}

function normalizeQuestionType(value: unknown, question: string): QuestionType {
  const text = String(value || "").toLowerCase();
  if (text === "single_choice" || text.includes("单选")) return "single_choice";
  if (text === "multiple_choice" || text.includes("多选")) return "multiple_choice";
  if (text === "calculation" || text.includes("计算")) return "calculation";
  if (text === "explanation" || text.includes("解释") || text.includes("简答")) return "explanation";
  if (/下列|正确的是|错误的是|不正确的是/.test(question) && /A[.．、:：)）]/i.test(question)) return "single_choice";
  return "unknown";
}

function normalizeStemRequirement(value: unknown, question: string): StemRequirement {
  const text = String(value || "");
  if (/不正确|错误项|选择错误|错误的是|不符合/.test(text) || /不正确的是|错误的是|不符合的是/.test(question)) {
    return text.includes("不正确") || question.includes("不正确") ? "选择不正确项" : "选择错误项";
  }
  if (/正确项|选择正确|正确的是|符合的是/.test(text) || /正确的是|符合的是/.test(question)) return "选择正确项";
  if (/求解|计算|求/.test(text)) return "求解";
  return "其他";
}

function normalizeFinalAnswer(value: string, questionType: QuestionType) {
  if (questionType !== "single_choice" && questionType !== "multiple_choice") return value.trim();
  const letters = Array.from(new Set((value.toUpperCase().match(/[A-D]/g) || [])));
  return letters.join("");
}

function normalizeAnswerLetters(value: string): OptionKey[] {
  return Array.from(new Set((value.toUpperCase().match(/[A-D]/g) || []))) as OptionKey[];
}

function serializeCore(core: DiagnosisCore) {
  return {
    subject: core.subject,
    grade: core.grade,
    question_type: core.questionType,
    stem_requirement: core.stemRequirement,
    final_answer: core.finalAnswer,
    final_answer_text: core.finalAnswerText,
    option_judgements: core.optionJudgements,
    knowledge_points: core.knowledgePoints,
    mistake_types: core.mistakeTypes,
    common_mistake: core.commonMistake,
    consistency_status: core.consistencyStatus
  };
}

function formatOptionAnalysis(item: OptionJudgement) {
  const label = item.judgement === "correct" ? "正确" : item.judgement === "incorrect" ? "错误" : "暂不确定";
  return `${label}：${item.reason}`;
}

function normalizeStep(value: unknown, index: number) {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const content = safeText(record.content, "");
  if (!content) return null;
  return {
    name: safeText(record.name, `Step ${index + 1}`),
    content: limitText(content, 240)
  };
}

function parseJsonObject<T extends Record<string, unknown>>(text: string): T {
  const cleaned = text
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  if (start < 0) throw new Error("DIAGNOSIS_TASK_JSON_ERROR");

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < cleaned.length; index += 1) {
    const char = cleaned[index];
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
      return JSON.parse(cleaned.slice(start, index + 1)) as T;
    }
  }

  throw new Error("DIAGNOSIS_TASK_JSON_ERROR");
}

function readValue(record: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    if (key in record) return record[key];
  }
  return undefined;
}

function readString(record: Record<string, unknown>, ...keys: string[]) {
  const value = readValue(record, ...keys);
  return typeof value === "string" ? value.trim() : "";
}

function readRecord(record: Record<string, unknown>, ...keys: string[]) {
  const value = readValue(record, ...keys);
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function normalizeStringArray(value: unknown) {
  return Array.isArray(value)
    ? value.map((item) => String(item).trim()).filter(Boolean)
    : [];
}

function safeText(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function limitText(value: string, maxLength: number) {
  const normalized = value.trim();
  return normalized.length <= maxLength ? normalized : `${normalized.slice(0, maxLength)}。`;
}
