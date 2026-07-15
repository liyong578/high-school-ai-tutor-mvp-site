"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";

type VoiceTarget = "summary" | null;

type StoredReport = {
  grade?: string;
  diagramUnderstanding?: string;
  diagramDescription?: string;
  isDiagramQuestion?: boolean;
  topicCard?: {
    subject?: string;
    chapter?: string;
    knowledgePoints?: string[];
    difficulty?: string;
  };
  choiceAnswer?: {
    finalAnswer?: string;
    correctOption?: string;
    correctContent?: string;
    reason?: string;
    commonMistake?: string;
    commonTrap?: string;
  } | null;
  conceptCard?: {
    oneSentence?: string;
    formulaMeaning?: string;
    examFocus?: string;
    commonMistakes?: string[];
  };
  solutionSteps?: Array<{
    name?: string;
    content?: string;
  }>;
  errorDiagnosis?: {
    tags?: string[];
    reason?: string;
    correctUnderstanding?: string;
    fixMethod?: string;
  };
  reviewAdvice?: {
    weakPoint?: string;
    parentSummary?: string;
    nextStep?: string;
    trainingDirection?: string;
  };
};

export default function ReportVoiceControls() {
  const pathname = usePathname();
  const [report, setReport] = useState<StoredReport | null>(null);
  const [activeTarget, setActiveTarget] = useState<VoiceTarget>(null);
  const [status, setStatus] = useState("");
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (pathname !== "/report") return;

    try {
      const stored = sessionStorage.getItem("latestStudyReport");
      setReport(stored ? JSON.parse(stored) as StoredReport : null);
    } catch {
      setReport(null);
    }
  }, [pathname]);

  useEffect(() => {
    return () => {
      stopSpeaking();
      if (statusTimerRef.current) {
        clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  const speechText = useMemo(() => buildCoreSpeechText(report), [report]);

  if (pathname !== "/report") return null;

  function showStatus(message: string, keep = false) {
    if (statusTimerRef.current) {
      clearTimeout(statusTimerRef.current);
    }
    setStatus(message);
    if (!keep) {
      statusTimerRef.current = setTimeout(() => setStatus(""), 2200);
    }
  }

  function handleToggle() {
    if (activeTarget) {
      stopSpeaking();
      setActiveTarget(null);
      showStatus("已关闭语音播报");
      return;
    }

    if (!supportsVoice()) {
      showStatus("当前浏览器暂不支持语音播报，请换用手机浏览器打开。", true);
      return;
    }

    if (!speechText.trim()) {
      showStatus("当前报告暂无可播报内容。", true);
      return;
    }

    stopSpeaking();

    const utterance = new SpeechSynthesisUtterance(speechText);
    utterance.lang = "zh-CN";
    utterance.rate = 0.92;
    utterance.pitch = 1;
    utterance.onend = () => {
      setActiveTarget(null);
      showStatus("语音播报已结束");
    };
    utterance.onerror = () => {
      setActiveTarget(null);
      showStatus("如果无法播放，请复制链接到手机浏览器中打开。", true);
    };

    setActiveTarget("summary");
    showStatus("正在语音播报重点", true);
    window.speechSynthesis.speak(utterance);
  }

  const isPlaying = Boolean(activeTarget);

  return (
    <div className="lh-voice-inline" data-export-exclude="true">
      <button
        aria-label={isPlaying ? "关闭语音播报" : "开启语音播报"}
        className={isPlaying ? "lh-voice-icon-button active" : "lh-voice-icon-button"}
        onClick={handleToggle}
        title={isPlaying ? "关闭语音播报" : "开启语音播报"}
        type="button"
      >
        <SpeakerIcon muted={!isPlaying} />
      </button>
      {status ? <span className="lh-voice-toast">{status}</span> : null}
      <style jsx global>{`
        .lh-voice-inline {
          align-items: center;
          display: inline-flex;
          position: relative;
        }
        .lh-voice-icon-button {
          align-items: center;
          background: transparent;
          border-radius: 999px;
          color: #334155;
          cursor: pointer;
          display: inline-flex;
          height: 30px;
          justify-content: center;
          padding: 0;
          transition: background 0.16s ease, color 0.16s ease, transform 0.16s ease;
          width: 30px;
        }
        .lh-voice-icon-button:hover,
        .lh-voice-icon-button.active {
          background: #eef6ff;
          color: var(--brand-color, #2563eb);
        }
        .lh-voice-icon-button:active {
          transform: scale(0.94);
        }
        .lh-voice-icon-button svg {
          height: 20px;
          width: 20px;
        }
        .lh-voice-toast {
          background: rgba(15, 23, 42, 0.92);
          border-radius: 8px;
          box-shadow: 0 12px 28px rgba(15, 23, 42, 0.22);
          color: #fff;
          font-size: 13px;
          font-weight: 800;
          left: 50%;
          line-height: 1.35;
          max-width: min(260px, calc(100vw - 28px));
          padding: 9px 12px;
          position: absolute;
          text-align: center;
          top: calc(100% + 10px);
          transform: translateX(-50%);
          white-space: nowrap;
          z-index: 40;
        }
        .lh-voice-toast::before {
          border-bottom: 6px solid rgba(15, 23, 42, 0.92);
          border-left: 6px solid transparent;
          border-right: 6px solid transparent;
          content: "";
          left: 50%;
          position: absolute;
          top: -6px;
          transform: translateX(-50%);
        }
        @media (max-width: 420px) {
          .lh-voice-icon-button {
            height: 28px;
            width: 28px;
          }
          .lh-voice-icon-button svg {
            height: 19px;
            width: 19px;
          }
        }
      `}</style>
    </div>
  );
}

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
      <path d="M4 9.5v5h4l5 4v-13l-5 4H4Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
      {muted ? (
        <>
          <path d="m18 9 3 3m0-3-3 3" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
          <path d="M16.5 6.5 21 11" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" opacity="0.18" />
        </>
      ) : (
        <>
          <path d="M16.2 8.2a5 5 0 0 1 0 7.1" stroke="currentColor" strokeLinecap="round" strokeWidth="2" />
          <path d="M18.8 5.6a8.8 8.8 0 0 1 0 12.8" stroke="currentColor" strokeLinecap="round" strokeWidth="2" />
        </>
      )}
    </svg>
  );
}

function supportsVoice() {
  return typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
}

function stopSpeaking() {
  if (supportsVoice()) {
    window.speechSynthesis.cancel();
  }
}

function buildCoreSpeechText(report: StoredReport | null) {
  if (!report) return "";

  const choiceAnswer = report.choiceAnswer?.finalAnswer || report.choiceAnswer?.correctOption || "";
  const knowledgePoints = report.topicCard?.knowledgePoints?.slice(0, 4).join("、") || "";
  const mistakeTags = report.errorDiagnosis?.tags?.slice(0, 3).join("、") || "";
  const solutionSteps = report.solutionSteps
    ?.slice(0, 4)
    .map((step, index) => `${index + 1}，${step.name || "关键步骤"}：${step.content || ""}`) || [];

  const segments = [
    "这份诊断报告的重点如下。",
    report.reviewAdvice?.parentSummary ? `家长摘要：${report.reviewAdvice.parentSummary}` : "",
    report.topicCard?.subject || report.grade || knowledgePoints
      ? `本题定位：${[report.grade, report.topicCard?.subject, report.topicCard?.chapter].filter(Boolean).join("，")}${knowledgePoints ? `，核心知识点是${knowledgePoints}` : ""}。`
      : "",
    choiceAnswer && choiceAnswer !== "不确定" ? `本题参考答案是${choiceAnswer}。${report.choiceAnswer?.correctContent || ""}` : "",
    report.isDiagramQuestion && (report.diagramUnderstanding || report.diagramDescription)
      ? `图形信息：${limitText(report.diagramUnderstanding || report.diagramDescription || "", 130)}`
      : "",
    mistakeTags ? `主要错因是${mistakeTags}。` : "",
    report.errorDiagnosis?.reason ? `为什么会错：${report.errorDiagnosis.reason}` : "",
    report.errorDiagnosis?.correctUnderstanding ? `正确理解：${report.errorDiagnosis.correctUnderstanding}` : "",
    solutionSteps.length ? `解题思路：${solutionSteps.join("。")}` : "",
    report.errorDiagnosis?.fixMethod ? `下次避免：${report.errorDiagnosis.fixMethod}` : "",
    report.choiceAnswer?.commonMistake || report.choiceAnswer?.commonTrap
      ? `易错提醒：${report.choiceAnswer.commonMistake || report.choiceAnswer.commonTrap}`
      : "",
    report.conceptCard?.examFocus ? `考试重点：${report.conceptCard.examFocus}` : "",
    report.reviewAdvice?.trainingDirection ? `训练方向：${report.reviewAdvice.trainingDirection}` : "",
    report.reviewAdvice?.nextStep ? `下一步建议：${report.reviewAdvice.nextStep}` : ""
  ];

  return dedupeSentences(segments.map(cleanSpeechText).filter(Boolean)).join("。");
}

function dedupeSentences(segments: string[]) {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const segment of segments) {
    const normalized = segment.replace(/[，。；：\s]/g, "").slice(0, 42);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(limitText(segment, 180));
  }

  return result.slice(0, 11);
}

function limitText(value: string, maxLength: number) {
  const text = cleanSpeechText(value);
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength)}。`;
}

function cleanSpeechText(value: string) {
  return value
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1 分之 $2")
    .replace(/([a-zA-Z]\w*)\s*:\s*([a-zA-Z]\w*)\s*=\s*([0-9.]+)\s*:\s*([0-9.]+)/g, "$1 比 $2 等于 $3 比 $4")
    .replace(/([A-Za-z])\s*:\s*([A-Za-z])/g, "$1 比 $2")
    .replace(/([0-9.]+)\s*:\s*([0-9.]+)/g, "$1 比 $2")
    .replace(/\\[a-zA-Z]+/g, "")
    .replace(/[{}$^_]/g, "")
    .replace(/[|｜]/g, "，")
    .replace(/\s+/g, " ")
    .replace(/[•·]/g, "，")
    .replace(/。{2,}/g, "。")
    .replace(/，{2,}/g, "，")
    .trim();
}
