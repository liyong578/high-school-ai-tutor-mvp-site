"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";

type VoiceTarget = "parent" | "mistake" | null;

type StoredReport = {
  errorDiagnosis?: {
    reason?: string;
  };
  reviewAdvice?: {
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
    return () => stopSpeaking();
  }, []);

  const parentSummary = useMemo(() => cleanSpeechText(report?.reviewAdvice?.parentSummary || report?.reviewAdvice?.nextStep || ""), [report]);
  const mistakeAnalysis = useMemo(() => cleanSpeechText(report?.errorDiagnosis?.reason || ""), [report]);
  const trainingSuggestion = useMemo(() => cleanSpeechText(report?.reviewAdvice?.trainingDirection || ""), [report]);

  if (pathname !== "/report") return null;

  function playText(target: Exclude<VoiceTarget, null>, text: string) {
    if (!supportsVoice()) {
      setStatus("当前浏览器暂不支持语音播报，请换用手机浏览器打开。");
      return;
    }

    const speechText = target === "parent" ? [text, trainingSuggestion].filter(Boolean).join("。") : text;
    if (!speechText.trim()) {
      setStatus("当前报告暂无可播报内容。");
      return;
    }

    stopSpeaking();

    const utterance = new SpeechSynthesisUtterance(speechText);
    utterance.lang = "zh-CN";
    utterance.rate = 0.92;
    utterance.pitch = 1;
    utterance.onend = () => setActiveTarget(null);
    utterance.onerror = () => {
      setActiveTarget(null);
      setStatus("如果无法播放，请复制链接到手机浏览器中打开。");
    };

    setActiveTarget(target);
    setStatus("正在播放");
    window.speechSynthesis.speak(utterance);
  }

  function handleStop() {
    stopSpeaking();
    setActiveTarget(null);
    setStatus("已停止播放。");
  }

  return (
    <section className="lh-card lh-voice-card" data-export-exclude="true">
      <div className="lh-voice-copy">
        <strong>语音播报</strong>
        <p>适合老师或家长快速听重点。</p>
      </div>
      <div className="lh-voice-actions">
        <button className="lh-outline-button small" onClick={() => playText("parent", parentSummary)} type="button">
          {activeTarget === "parent" ? "正在播放" : "听家长摘要"}
        </button>
        <button className="lh-outline-button small" onClick={() => playText("mistake", mistakeAnalysis)} type="button">
          {activeTarget === "mistake" ? "正在播放" : "听错因分析"}
        </button>
        <button className="lh-outline-button small muted" onClick={handleStop} type="button">停止播放</button>
      </div>
      <p className="lh-voice-status">{status || "如果无法播放，请复制链接到手机浏览器中打开。"}</p>
      <style jsx global>{`
        .lh-voice-card {
          align-items: center;
          display: flex;
          gap: 14px;
          justify-content: space-between;
          margin-bottom: 16px;
          padding: 16px 18px;
        }
        .lh-voice-copy strong {
          color: #0f172a;
          display: block;
          font-size: 18px;
          font-weight: 950;
          margin-bottom: 4px;
        }
        .lh-voice-copy p,
        .lh-voice-status {
          color: #64748b;
          font-size: 13px;
          line-height: 1.5;
          margin: 0;
        }
        .lh-voice-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          justify-content: flex-end;
        }
        .lh-voice-actions .lh-outline-button {
          background: #f8fafc;
          border: 1px solid #dbe7f5;
          box-shadow: none;
          color: #1d4ed8;
          margin: 0;
          min-height: 36px;
          padding: 0 12px;
        }
        .lh-voice-actions .lh-outline-button.muted {
          color: #475569;
        }
        .lh-voice-status {
          flex-basis: 100%;
          text-align: right;
        }
        @media (max-width: 640px) {
          .lh-voice-card {
            align-items: stretch;
            flex-direction: column;
          }
          .lh-voice-actions {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
          .lh-voice-actions .lh-outline-button {
            font-size: 13px;
            padding: 0 6px;
            white-space: nowrap;
          }
          .lh-voice-status {
            text-align: left;
          }
        }
      `}</style>
    </section>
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
    .trim();
}
