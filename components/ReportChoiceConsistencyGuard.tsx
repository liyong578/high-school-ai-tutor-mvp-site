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
      if (!hasConflictingChoiceAnswer(report)) return;

      report.choiceAnswer = {
        ...(report.choiceAnswer || {}),
        correctOption: "不确定",
        correctContent: warningText,
        reason: warningText,
        consistencyWarning: warningText
      };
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

function saysCorrect(text: string) {
  return /(^|[，。；;\s])正确/.test(text) || /是正确的|选项正确/.test(text);
}

function saysWrong(text: string) {
  return /(^|[，。；;\s])错误/.test(text) || /不正确|明显错误|不是/.test(text);
}
