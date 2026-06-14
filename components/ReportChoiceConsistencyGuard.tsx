"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

type CachedReport = {
  choiceAnswer?: {
    correctOption?: string;
    correctContent?: string;
    reason?: string;
    optionAnalysis?: Record<string, string>;
    commonTrap?: string;
    consistencyWarning?: string;
  } | null;
};

type StemRequirement = "correct" | "incorrect" | "unknown";

const OPTIONS = ["A", "B", "C", "D"];
const warningText = "本题诊断结果存在不一致，请重新诊断。";

export default function ReportChoiceConsistencyGuard() {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname !== "/report") return;

    try {
      const stored = sessionStorage.getItem("latestStudyReport");
      if (!stored) return;

      const report = JSON.parse(stored) as CachedReport;
      const questionText = sessionStorage.getItem("latestQuestionText") || "";
      const repaired = repairChoiceAnswer(report, questionText);
      if (!repaired) return;

      sessionStorage.setItem("latestStudyReport", JSON.stringify(report));
      window.location.reload();
    } catch {
      // Keep the report readable if cached data is not valid JSON.
    }
  }, [pathname]);

  return null;
}

function repairChoiceAnswer(report: CachedReport, questionText: string) {
  const choiceAnswer = report.choiceAnswer;
  const currentOption = choiceAnswer?.correctOption || "";

  if (!choiceAnswer) return false;

  const optionAnalysis = choiceAnswer.optionAnalysis || {};
  const requirement = inferStemRequirement(questionText, optionAnalysis);
  const inferredOption = inferAnswerFromOptionAnalysis(optionAnalysis, requirement);
  const needsRepair = currentOption === "不确定" || currentOption === "" || hasConflictingChoiceAnswer(report);

  if (!needsRepair) return false;

  if (inferredOption && inferredOption !== currentOption) {
    choiceAnswer.correctOption = inferredOption;
    choiceAnswer.correctContent = buildCorrectContent(inferredOption, optionAnalysis[inferredOption] || "");
    choiceAnswer.reason = optionAnalysis[inferredOption] || `本题应选 ${inferredOption}。`;
    choiceAnswer.consistencyWarning = "";
    return true;
  }

  if (currentOption !== "不确定" || choiceAnswer.correctContent !== warningText || choiceAnswer.reason !== warningText) {
    choiceAnswer.correctOption = "不确定";
    choiceAnswer.correctContent = warningText;
    choiceAnswer.reason = warningText;
    choiceAnswer.consistencyWarning = warningText;
    return true;
  }

  return false;
}

function hasConflictingChoiceAnswer(report: CachedReport) {
  const choiceAnswer = report.choiceAnswer;
  const correctOption = choiceAnswer?.correctOption;

  if (!choiceAnswer || !correctOption || correctOption === "不确定" || !OPTIONS.includes(correctOption)) return false;

  const optionAnalysis = choiceAnswer.optionAnalysis || {};
  const selectedAnalysis = optionAnalysis[correctOption] || "";
  const otherCorrectOption = OPTIONS.some((option) => option !== correctOption && saysCorrect(optionAnalysis[option] || ""));
  const selectedSaysWrong = saysWrong(selectedAnalysis);
  const trapMentionsSelected = new RegExp(`误选\\s*${correctOption}|易错[^。；;]*${correctOption}|最易误选\\s*${correctOption}`).test(choiceAnswer.commonTrap || "");
  const reasonSaysSelectedWrong = saysWrong(choiceAnswer.reason || "") && new RegExp(correctOption).test(choiceAnswer.reason || "");

  return selectedSaysWrong || trapMentionsSelected || (otherCorrectOption && reasonSaysSelectedWrong);
}

function inferAnswerFromOptionAnalysis(optionAnalysis: Record<string, string>, requirement: StemRequirement) {
  if (requirement === "unknown") return "";

  const candidates = OPTIONS.filter((option) => {
    const text = optionAnalysis[option] || "";
    return requirement === "correct" ? saysCorrect(text) && !saysWrong(text) : saysWrong(text) && !saysCorrect(text);
  });

  return candidates.length === 1 ? candidates[0] : "";
}

function inferStemRequirement(questionText: string, optionAnalysis: Record<string, string>): StemRequirement {
  if (/不正确的是|错误的是|不符合的是|不合理的是|不可能的是/.test(questionText)) return "incorrect";
  if (/正确的是|正确的有|可能正确的是|一定正确的是|符合的是|合理的是/.test(questionText)) return "correct";

  const correctCount = OPTIONS.filter((option) => saysCorrect(optionAnalysis[option] || "") && !saysWrong(optionAnalysis[option] || "")).length;
  const wrongCount = OPTIONS.filter((option) => saysWrong(optionAnalysis[option] || "") && !saysCorrect(optionAnalysis[option] || "")).length;

  if (correctCount === 1 && wrongCount >= 1) return "correct";
  if (wrongCount === 1 && correctCount >= 1) return "incorrect";
  return "unknown";
}

function buildCorrectContent(option: string, analysis: string) {
  const cleaned = analysis.replace(/^\s*正确[。；;，,：:]?\s*/, "").trim();
  return cleaned || `本题应选 ${option}`;
}

function saysCorrect(text: string) {
  return /(^|[，。；;\s])正确/.test(text) || /是正确的|选项正确/.test(text);
}

function saysWrong(text: string) {
  return /(^|[，。；;\s])错误/.test(text) || /不正确|明显错误|不是/.test(text);
}
