import type { ChoiceAnswer, ChoiceJudgement, StudyReport } from "@/lib/types";

type RawChoiceAnswer = Partial<ChoiceAnswer> & {
  question_type?: ChoiceAnswer["questionType"];
  stem_requirement?: ChoiceAnswer["stemRequirement"];
  final_answer?: string;
  option_judgements?: Record<string, unknown>;
  common_mistake?: string;
};

const OPTIONS = ["A", "B", "C", "D"] as const;
type Option = typeof OPTIONS[number];
const warningText = "本题诊断结果存在不一致，请重新诊断。";

export function stabilizeChoiceAnswer(report: StudyReport): StudyReport {
  return {
    ...report,
    choiceAnswer: normalizeStableChoiceAnswer(report.choiceAnswer)
  };
}

function normalizeStableChoiceAnswer(choiceAnswer: StudyReport["choiceAnswer"]): ChoiceAnswer | null {
  if (!choiceAnswer) return null;

  const raw = choiceAnswer as RawChoiceAnswer;
  const optionJudgements = normalizeOptionJudgements(raw.optionJudgements || raw.option_judgements);
  const stemRequirement = normalizeStemRequirement(raw.stemRequirement || raw.stem_requirement || inferStemRequirementFromJudgements(optionJudgements));
  const questionType = normalizeQuestionType(raw.questionType || raw.question_type || "unknown");
  const explicitFinalAnswer = normalizeFinalAnswer(raw.finalAnswer || raw.final_answer || "");
  const derivedFinalAnswer = optionJudgements ? deriveFinalAnswer(stemRequirement, optionJudgements) : "";
  const explicitHasConflict = Boolean(explicitFinalAnswer && optionJudgements && getConsistencyWarning(explicitFinalAnswer, stemRequirement, optionJudgements));
  const finalAnswer = explicitHasConflict && derivedFinalAnswer ? derivedFinalAnswer : explicitFinalAnswer || derivedFinalAnswer;
  const commonMistake = String(raw.commonMistake || raw.common_mistake || raw.commonTrap || "").trim();

  const fallbackOptionAnalysis = {
    A: choiceAnswer.optionAnalysis?.A || "题目未给出该选项。",
    B: choiceAnswer.optionAnalysis?.B || "题目未给出该选项。",
    C: choiceAnswer.optionAnalysis?.C || "题目未给出该选项。",
    D: choiceAnswer.optionAnalysis?.D || "题目未给出该选项。"
  };

  if (!finalAnswer || !optionJudgements) {
    return {
      ...choiceAnswer,
      questionType,
      stemRequirement,
      finalAnswer: "",
      optionJudgements: optionJudgements || undefined,
      commonMistake,
      consistencyWarning: warningText,
      correctOption: "不确定",
      correctContent: warningText,
      reason: warningText,
      optionAnalysis: fallbackOptionAnalysis,
      commonTrap: commonMistake || choiceAnswer.commonTrap || "请重新诊断后再查看易错提醒。"
    };
  }

  const consistencyWarning = getConsistencyWarning(finalAnswer, stemRequirement, optionJudgements);
  const finalOptions = parseAnswerOptions(finalAnswer);
  const correctOption = consistencyWarning || finalOptions.length !== 1 ? "不确定" : finalOptions[0];

  return {
    ...choiceAnswer,
    questionType,
    stemRequirement,
    finalAnswer,
    optionJudgements,
    commonMistake,
    consistencyWarning,
    correctOption,
    correctContent: consistencyWarning ? warningText : getFinalReasonText(finalOptions, optionJudgements) || choiceAnswer.correctContent || `本题应选 ${finalAnswer}`,
    reason: consistencyWarning ? warningText : getFinalReasonText(finalOptions, optionJudgements) || choiceAnswer.reason || `本题应选 ${finalAnswer}。`,
    optionAnalysis: {
      A: optionJudgements.A.reason || fallbackOptionAnalysis.A,
      B: optionJudgements.B.reason || fallbackOptionAnalysis.B,
      C: optionJudgements.C.reason || fallbackOptionAnalysis.C,
      D: optionJudgements.D.reason || fallbackOptionAnalysis.D
    },
    commonTrap: commonMistake || choiceAnswer.commonTrap || "注意不要只凭关键词选项，要回到题干条件判断。"
  };
}

function normalizeQuestionType(value: unknown): ChoiceAnswer["questionType"] {
  return value === "single_choice" || value === "multiple_choice" ? value : "unknown";
}

function normalizeStemRequirement(value: unknown): NonNullable<ChoiceAnswer["stemRequirement"]> {
  const text = String(value || "");
  if (text.includes("不正确")) return "选择不正确项";
  if (text.includes("错误")) return "选择错误项";
  if (text.includes("正确")) return "选择正确项";
  return "其他";
}

function normalizeFinalAnswer(value: unknown) {
  const text = String(value || "").toUpperCase();
  const letters = Array.from(new Set((text.match(/[A-D]/g) || [])));
  return letters.join("");
}

function normalizeOptionJudgements(value: unknown): ChoiceAnswer["optionJudgements"] | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const result = {} as NonNullable<ChoiceAnswer["optionJudgements"]>;

  for (const option of OPTIONS) {
    const raw = record[option] as { judgement?: unknown; reason?: unknown } | undefined;
    const judgement = normalizeJudgement(raw?.judgement);
    result[option] = {
      judgement,
      reason: String(raw?.reason || "").trim()
    };
  }

  return result;
}

function normalizeJudgement(value: unknown): ChoiceJudgement {
  return value === "correct" || value === "incorrect" ? value : "unknown";
}

function inferStemRequirementFromJudgements(optionJudgements: ChoiceAnswer["optionJudgements"] | null): NonNullable<ChoiceAnswer["stemRequirement"]> {
  if (!optionJudgements) return "其他";
  const correctCount = OPTIONS.filter((option) => optionJudgements[option].judgement === "correct").length;
  const incorrectCount = OPTIONS.filter((option) => optionJudgements[option].judgement === "incorrect").length;

  if (correctCount === 1) return "选择正确项";
  if (incorrectCount === 1 && correctCount >= 1) return "选择错误项";
  return "其他";
}

function deriveFinalAnswer(stemRequirement: NonNullable<ChoiceAnswer["stemRequirement"]>, optionJudgements: NonNullable<ChoiceAnswer["optionJudgements"]>) {
  if (stemRequirement === "选择正确项") {
    return OPTIONS.filter((option) => optionJudgements[option].judgement === "correct").join("");
  }

  if (stemRequirement === "选择不正确项" || stemRequirement === "选择错误项") {
    return OPTIONS.filter((option) => optionJudgements[option].judgement === "incorrect").join("");
  }

  return "";
}

function getConsistencyWarning(finalAnswer: string, stemRequirement: NonNullable<ChoiceAnswer["stemRequirement"]>, optionJudgements: NonNullable<ChoiceAnswer["optionJudgements"]>) {
  const finalOptions = parseAnswerOptions(finalAnswer);
  if (!finalOptions.length) return warningText;

  if (stemRequirement === "选择正确项") {
    return finalOptions.every((option) => optionJudgements[option].judgement === "correct") ? "" : warningText;
  }

  if (stemRequirement === "选择不正确项" || stemRequirement === "选择错误项") {
    return finalOptions.every((option) => optionJudgements[option].judgement === "incorrect") ? "" : warningText;
  }

  return warningText;
}

function getFinalReasonText(finalOptions: Option[], optionJudgements: NonNullable<ChoiceAnswer["optionJudgements"]>) {
  if (finalOptions.length !== 1) return "";
  return optionJudgements[finalOptions[0]].reason;
}

function parseAnswerOptions(value: string): Option[] {
  return OPTIONS.filter((option) => value.includes(option));
}
