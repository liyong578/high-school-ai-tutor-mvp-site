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
const reloadMarker = "choiceConsistencyGuardReloaded";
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

      if (sessionStorage.getItem(reloadMarker) !== "true") {
        sessionStorage.setItem(reloadMarker, "true");
        window.location.reload();
      }
    } catch {
      // Keep the report readable if cached data is not valid JSON.
    }
  }, [pathname]);

  useEffect(() => {
    if (pathname !== "/report") {
      sessionStorage.removeItem(reloadMarker);
    }
  }, [pathname]);

  return null;
}

function repairChoiceAnswer(report: CachedReport, questionText: string) {
  const choiceAnswer = report.choiceAnswer;
  const correctOption = choiceAnswer?.correctOption;

  if (!choiceAnswer || !correctOption || correctOption === "不确定" || !OPTIONS.includes(correctOption)) return false;
  if (!hasConflictingChoiceAnswer(report)) return false;

  const inferredOption = inferAnswerFromOptionAnalysis(choiceAnswer.optionAnalysis || {}, inferStemRequirement(questionText));

  if (inferredOption) {
    choiceAnswer.correctOption = inferredOption;
    choiceAnswer.correctContent = buildCorrectContent(inferredOption, choiceAnswer.optionAnalysis?.[inferredOption] || "");
    choiceAnswer.reason = choiceAnswer.optionAnalysis?.[inferredOption] || `本题应选 ${inferredOption}。`;
    choiceAnswer.consistencyWarning = "";
  } else {
    choiceAnswer.correctOption = "不确定";
    choiceAnswer.correctContent = warningText;
    choiceAnswer.reason = warningText;
    choiceAnswer.consistencyWarning = warningText;
  }

  return true;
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

function inferStemRequirement(questionText: string): StemRequirement {
  if (/不正确的是|错误的是|不符合的是|不合理的是|不可能的是/.test(questionText)) return "incorrect";
  if (/正确的是|正确的有|可能正确的是|一定正确的是|符合的是|合理的是/.test(questionText)) return "correct";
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
