import { stabilizeChoiceAnswer } from "@/lib/model/choiceConsistency";
import { normalizeGrade, normalizeReport } from "@/lib/model/reportPrompt";
import type { ChoiceAnswer, ChoiceJudgement, DiagnosisInput, StudyReport } from "@/lib/types";

type ChatJson = (messages: Array<{ role: "system" | "user"; content: string }>, label: string) => Promise<unknown>;

type DiagnosisCore = {
  subject?: string;
  grade?: string;
  question_type?: "single_choice" | "multiple_choice" | "calculation" | "explanation" | "unknown";
  stem_requirement?: "选择正确项" | "选择不正确项" | "选择错误项" | "求解" | "其他";
  final_answer?: string;
  option_judgements?: Record<string, { judgement?: "correct" | "incorrect" | "unknown"; reason?: string }>;
  knowledge_points?: string[];
  mistake_types?: string[];
  common_mistake?: string;
  diagram_understanding?: string;
  consistency_status?: "consistent" | "inconsistent";
};

type StudentModule = {
  mistake_reason?: string;
  correct_understanding?: string;
  fix_method?: string;
  concept_explanation?: string;
  formula_meaning?: string;
  exam_focus?: string;
  solution_steps?: Array<{ name: string; content: string }>;
  option_analysis?: Record<string, string>;
};

type ParentModule = {
  parent_summary?: string;
  weak_point?: string;
  next_step?: string;
  training_direction?: string;
  teacher_talk?: string;
  common_trap_expanded?: string;
};

const CHOICE_OPTIONS = ["A", "B", "C", "D"] as const;
type ChoiceOption = typeof CHOICE_OPTIONS[number];

export async function runParallelDiagnosis(input: DiagnosisInput, chatJson: ChatJson): Promise<StudyReport> {
  const startedAt = Date.now();
  const coreStartedAt = Date.now();
  const core = normalizeCore(await chatJson(buildCoreMessages(input), "diagnosis_core"));
  console.info("[Diagnose Parallel] diagnosis_coreMs:", Date.now() - coreStartedAt);

  const moduleStartedAt = Date.now();
  const [studentResult, parentResult] = await Promise.allSettled([
    chatJson(buildStudentModuleMessages(input, core), "student_module"),
    chatJson(buildParentModuleMessages(input, core), "parent_module")
  ]);
  console.info("[Diagnose Parallel] parallelModulesMs:", Date.now() - moduleStartedAt);

  const studentModule = studentResult.status === "fulfilled" ? normalizeStudentModule(studentResult.value) : buildFallbackStudentModule(core);
  const parentModule = parentResult.status === "fulfilled" ? normalizeParentModule(parentResult.value) : buildFallbackParentModule(core);
  console.info("[Diagnose Parallel] studentModuleStatus:", studentResult.status);
  console.info("[Diagnose Parallel] parentModuleStatus:", parentResult.status);

  const mergeStartedAt = Date.now();
  const report = buildReport(input, core, studentModule, parentModule);
  const normalizedReport = normalizeReport(report, { isDiagramQuestion: input.isDiagramQuestion });
  const normalized = stabilizeChoiceAnswer({
    ...normalizedReport,
    choiceAnswer: report.choiceAnswer || normalizedReport.choiceAnswer
  });
  console.info("[Diagnose Parallel] finalMergeCheckMs:", Date.now() - mergeStartedAt);
  console.info("[Diagnose Parallel] totalMs:", Date.now() - startedAt);
  return normalized;
}

function buildCoreMessages(input: DiagnosisInput) {
  return [
    {
      role: "system" as const,
      content: [
        "你只负责快速生成 diagnosis_core，不写完整长报告。",
        "必须先判断题干要求，再逐项判断，最后推出最终答案。",
        "common_mistake 只能作为易错提醒，绝不能覆盖 final_answer。",
        "如果已有 diagram_understanding，只引用它，不重新生成图形理解。",
        "只输出 JSON，不要 Markdown。"
      ].join("\n")
    },
    {
      role: "user" as const,
      content: JSON.stringify({
        subject: input.subject === "chemistry" ? "化学" : "物理",
        grade: normalizeGrade(input.grade),
        chapter: input.chapter || "不确定",
        question: input.question,
        studentAnswer: input.studentAnswer || "",
        stuckPoint: input.stuckPoint || "",
        isDiagramQuestion: Boolean(input.isDiagramQuestion),
        diagram_understanding: input.isDiagramQuestion ? input.diagramUnderstanding || input.diagramDescription || "" : "",
        output_shape: {
          subject: "物理/化学",
          grade: "高一/高二/高三",
          question_type: "single_choice/multiple_choice/calculation/explanation/unknown",
          stem_requirement: "选择正确项/选择不正确项/选择错误项/求解/其他",
          final_answer: "最终答案",
          option_judgements: {
            A: { judgement: "correct/incorrect/unknown", reason: "一句话理由" },
            B: { judgement: "correct/incorrect/unknown", reason: "一句话理由" },
            C: { judgement: "correct/incorrect/unknown", reason: "一句话理由" },
            D: { judgement: "correct/incorrect/unknown", reason: "一句话理由" }
          },
          knowledge_points: ["核心知识点"],
          mistake_types: ["错因类型"],
          common_mistake: "最易误选项或常见错误",
          diagram_understanding: "引用已有图形理解",
          consistency_status: "consistent/inconsistent"
        }
      })
    }
  ];
}

function buildStudentModuleMessages(input: DiagnosisInput, core: DiagnosisCore) {
  return [
    {
      role: "system" as const,
      content: [
        "你负责生成学生诊断模块。必须使用 diagnosis_core 作为唯一事实来源。",
        "不允许重新判断 final_answer，不允许修改 option_judgements。",
        "如果提到答案，只能引用 diagnosis_core.final_answer。",
        "只输出 JSON，不要 Markdown。"
      ].join("\n")
    },
    {
      role: "user" as const,
      content: JSON.stringify({
        diagnosis_core: core,
        question: input.question,
        output_shape: {
          mistake_reason: "为什么会错",
          correct_understanding: "正确理解",
          fix_method: "下次怎么避免",
          concept_explanation: "关键知识点解释",
          formula_meaning: "公式或关系含义",
          exam_focus: "考试怎么考",
          solution_steps: [{ name: "Step 1", content: "步骤内容" }],
          option_analysis: { A: "详细解析", B: "详细解析", C: "详细解析", D: "详细解析" }
        }
      })
    }
  ];
}

function buildParentModuleMessages(input: DiagnosisInput, core: DiagnosisCore) {
  return [
    {
      role: "system" as const,
      content: [
        "你负责生成家长与训练模块。必须使用 diagnosis_core 作为唯一事实来源。",
        "不允许重新判断 final_answer，不允许修改 option_judgements。",
        "如果提到易错项，只能引用 diagnosis_core.common_mistake。",
        "只输出 JSON，不要 Markdown。"
      ].join("\n")
    },
    {
      role: "user" as const,
      content: JSON.stringify({
        diagnosis_core: core,
        grade: normalizeGrade(input.grade),
        output_shape: {
          parent_summary: "家长摘要",
          weak_point: "薄弱点",
          next_step: "下一步建议",
          training_direction: "推荐训练方向",
          teacher_talk: "老师沟通话术/课程方向",
          common_trap_expanded: "易错提醒扩展说明"
        }
      })
    }
  ];
}

function buildReport(input: DiagnosisInput, core: DiagnosisCore, student: StudentModule, parent: ParentModule): StudyReport {
  const grade = normalizeGrade(input.grade);
  const subjectName = input.subject === "chemistry" ? "化学" : "物理";
  const knowledgePoints = normalizeStringArray(core.knowledge_points, [input.chapter || "自动识别"]);
  const mistakeTypes = normalizeStringArray(core.mistake_types, [input.subject === "chemistry" ? "概念混淆" : "概念理解问题"]);
  const isChoice = core.question_type === "single_choice" || core.question_type === "multiple_choice" || Boolean(core.option_judgements);
  const optionJudgements = normalizeOptionJudgements(core.option_judgements);
  const finalAnswer = normalizeFinalAnswer(core.final_answer || deriveAnswer(core.stem_requirement, optionJudgements));

  return {
    grade,
    diagramDescription: input.diagramDescription,
    diagramUnderstanding: input.diagramUnderstanding || input.diagramDescription,
    isDiagramQuestion: input.isDiagramQuestion,
    topicCard: {
      subject: subjectName,
      chapter: input.chapter || "自动识别",
      knowledgePoints,
      difficulty: "中等"
    },
    choiceAnswer: isChoice ? {
      questionType: core.question_type === "multiple_choice" ? "multiple_choice" : core.question_type === "single_choice" ? "single_choice" : "unknown",
      stemRequirement: normalizeStemRequirement(core.stem_requirement),
      finalAnswer,
      optionJudgements,
      commonMistake: core.common_mistake || parent.common_trap_expanded || "注意不要把易错项当成最终答案。",
      correctOption: finalAnswer.length === 1 ? finalAnswer as "A" | "B" | "C" | "D" : "不确定",
      correctContent: finalAnswer ? `本题应选 ${finalAnswer}` : "本题诊断结果存在不一致，请重新诊断。",
      reason: getOptionReason(finalAnswer, optionJudgements) || `本题应选 ${finalAnswer}`,
      optionAnalysis: {
        A: student.option_analysis?.A || optionJudgements.A.reason || "未识别到该选项解析。",
        B: student.option_analysis?.B || optionJudgements.B.reason || "未识别到该选项解析。",
        C: student.option_analysis?.C || optionJudgements.C.reason || "未识别到该选项解析。",
        D: student.option_analysis?.D || optionJudgements.D.reason || "未识别到该选项解析。"
      },
      commonTrap: core.common_mistake || parent.common_trap_expanded || "注意不要只凭关键词选项，要回到题干条件判断。"
    } : null,
    conceptCard: {
      oneSentence: student.concept_explanation || "先回到题干条件，再判断对应知识点和方法。",
      lifeAnalogy: "先看清规则和条件，再决定用哪种方法处理。",
      formulaMeaning: student.formula_meaning || "公式或关系式要结合题干条件判断适用范围。",
      commonMistakes: [core.common_mistake || parent.common_trap_expanded || "容易把表面相似的条件当成同一类问题。"],
      examFocus: student.exam_focus || "考查条件提取、概念判断和方法适用范围。"
    },
    solutionSteps: student.solution_steps?.length ? student.solution_steps : [
      { name: "Step 1 找条件", content: "先圈出题干已知条件和问法。" },
      { name: "Step 2 判考点", content: `本题核心知识点：${knowledgePoints.join("、")}。` },
      { name: "Step 3 逐步推理", content: student.correct_understanding || "根据条件逐步判断。" }
    ],
    errorDiagnosis: {
      tags: mistakeTypes,
      reason: student.mistake_reason || "主要问题在条件提取和概念判断不够稳定。",
      correctUnderstanding: student.correct_understanding || "先明确题干要求，再按条件逐项判断。",
      fixMethod: student.fix_method || "下次先写出题干要求和关键条件，再判断选项或列式。"
    },
    practiceQuestions: [],
    practiceSummary: {
      completedCount: 0,
      correctCount: 0,
      remainingMistakeTags: mistakeTypes,
      nextRecommendation: "看完诊断后，再生成三道同类题进行巩固。"
    },
    reviewAdvice: {
      weakPoint: parent.weak_point || mistakeTypes.join("、"),
      nextStep: parent.next_step || "先回看错因和关键知识点，再做同类训练。",
      trainingDirection: parent.training_direction || "围绕本题核心知识点和错因标签做同类训练。",
      parentSummary: parent.parent_summary || `本题暴露出孩子在【${mistakeTypes.join("、")}】上还不够稳定，建议先看诊断，再做同类练习。`
    }
  };
}

function normalizeCore(value: unknown): DiagnosisCore {
  return value && typeof value === "object" ? value as DiagnosisCore : { consistency_status: "inconsistent" };
}

function normalizeStudentModule(value: unknown): StudentModule {
  return value && typeof value === "object" ? value as StudentModule : {};
}

function normalizeParentModule(value: unknown): ParentModule {
  return value && typeof value === "object" ? value as ParentModule : {};
}

function buildFallbackStudentModule(core: DiagnosisCore): StudentModule {
  return {
    mistake_reason: "本题核心诊断已完成，详细分析暂时不完整。请先根据正确答案和选项判断核对错因。",
    correct_understanding: `本题应围绕 ${normalizeStringArray(core.knowledge_points, ["核心知识点"]).join("、")} 进行判断。`,
    fix_method: "下次先写出题干要求，再逐项判断。"
  };
}

function buildFallbackParentModule(core: DiagnosisCore): ParentModule {
  return {
    parent_summary: `本题主要暴露出孩子在 ${normalizeStringArray(core.mistake_types, ["条件判断"]).join("、")} 上还不够稳定。`,
    training_direction: "建议继续做同类题，重点训练条件提取和逐项判断。"
  };
}

function normalizeStringArray(value: unknown, fallback: string[]) {
  const items = Array.isArray(value) ? value.map((item) => String(item).trim()).filter(Boolean) : [];
  return items.length ? items.slice(0, 3) : fallback;
}

function normalizeOptionJudgements(value: DiagnosisCore["option_judgements"]): NonNullable<ChoiceAnswer["optionJudgements"]> {
  return {
    A: normalizeOptionJudgement(value?.A),
    B: normalizeOptionJudgement(value?.B),
    C: normalizeOptionJudgement(value?.C),
    D: normalizeOptionJudgement(value?.D)
  };
}

function normalizeOptionJudgement(value: { judgement?: string; reason?: string } | undefined): { judgement: ChoiceJudgement; reason: string } {
  const judgement: ChoiceJudgement = value?.judgement === "correct" || value?.judgement === "incorrect" ? value.judgement : "unknown";
  return { judgement, reason: value?.reason || "" };
}

function normalizeFinalAnswer(value: string) {
  return Array.from(new Set(String(value || "").toUpperCase().match(/[A-D]/g) || [])).join("");
}

function deriveAnswer(stemRequirement: string | undefined, optionJudgements: ReturnType<typeof normalizeOptionJudgements>) {
  const requirement = normalizeStemRequirement(stemRequirement);
  if (requirement === "选择正确项") return CHOICE_OPTIONS.filter((option) => optionJudgements[option].judgement === "correct").join("");
  if (requirement === "选择不正确项" || requirement === "选择错误项") return CHOICE_OPTIONS.filter((option) => optionJudgements[option].judgement === "incorrect").join("");
  return "";
}

function normalizeStemRequirement(value: string | undefined): "选择正确项" | "选择不正确项" | "选择错误项" | "其他" {
  const text = String(value || "");
  if (text.includes("不正确")) return "选择不正确项";
  if (text.includes("错误")) return "选择错误项";
  if (text.includes("正确")) return "选择正确项";
  return "其他";
}

function getOptionReason(finalAnswer: string, optionJudgements: ReturnType<typeof normalizeOptionJudgements>) {
  if (finalAnswer.length !== 1) return "";
  return optionJudgements[finalAnswer as ChoiceOption].reason;
}
