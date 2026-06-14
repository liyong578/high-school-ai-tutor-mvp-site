"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import HeroCard from "@/components/HeroCard";
import type { Grade } from "@/lib/types";

const chapters = {
  physics: ["不确定", "力与运动", "能量动量", "电场", "磁场", "电路", "实验"],
  chemistry: ["不确定", "化学反应原理", "化学平衡", "电化学", "离子反应", "氧化还原", "实验"]
};

const grades: Grade[] = ["高一", "高二", "高三"];

const OCR_WAIT_MESSAGES = [
  "正在整理题目内容，请稍等……",
  "正在核对题干、选项和公式……",
  "正在把图片内容整理成可修改文字……",
  "马上好了，请稍等一下……"
];
const OCR_RETRYING_MESSAGE = "正在整理题目内容，请稍等……";
const OCR_SLOW_MESSAGE = "如果等待较久，也可以先手动输入题干、选项和公式。";
const OCR_FINAL_NETWORK_MESSAGE = "题目内容未能完整提取，你可以手动输入题干、选项和公式。";
const OCR_FINAL_GENERIC_MESSAGE = "题目内容未能完整提取，你可以手动输入题干、选项和公式。";
const DIAGNOSIS_RETRYING_MESSAGE = "AI服务连接波动，正在自动重试一次……";
const uploadHelpText = "如果点击后无法打开相册，请复制当前链接到手机自带浏览器中打开。";

type Subject = "physics" | "chemistry";
type OcrMode = "auto" | "enhance";

type OcrResponse = {
  success?: boolean;
  extractedText?: string;
  enhancedText?: string;
  diagramDescription?: string;
  diagramUnderstanding?: string;
  hasDiagramSuspected?: boolean;
  userMessage?: string;
  subjectGuess?: "physics" | "chemistry" | "unknown";
  provider?: "tencent" | "bestopenapi";
  fallbackUsed?: boolean;
  fallbackReason?: string;
  durationMs?: number;
  errorType?: string;
  message?: string;
  quality?: "good" | "medium" | "poor";
  isGoodEnough?: boolean;
};

export default function AnalysisClient() {
  return (
    <Suspense fallback={<main className="container">正在加载...</main>}>
      <AnalysisContent />
    </Suspense>
  );
}

function AnalysisContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialSubject = searchParams.get("subject") === "chemistry" ? "chemistry" : "physics";
  const [subject, setSubject] = useState<Subject>(initialSubject);
  const [grade, setGrade] = useState<Grade>("高二");
  const [chapter, setChapter] = useState("不确定");
  const [question, setQuestion] = useState("");
  const [diagramUnderstanding, setDiagramUnderstanding] = useState("");
  const [isDiagramQuestion, setIsDiagramQuestion] = useState(false);
  const [studentAnswer, setStudentAnswer] = useState("");
  const [stuckPoint, setStuckPoint] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrMode, setOcrMode] = useState<OcrMode>("auto");
  const [ocrElapsedSeconds, setOcrElapsedSeconds] = useState(0);
  const [ocrMessage, setOcrMessage] = useState("");
  const [ocrSuccess, setOcrSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [diagnosisElapsedSeconds, setDiagnosisElapsedSeconds] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ocrLoading) return;

    const startedAt = Date.now();
    setOcrElapsedSeconds(0);
    const timer = window.setInterval(() => {
      setOcrElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [ocrLoading]);

  useEffect(() => {
    if (!loading) return;

    const startedAt = Date.now();
    setDiagnosisElapsedSeconds(0);
    const timer = window.setInterval(() => {
      setDiagnosisElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [loading]);

  const subjectName = subject === "physics" ? "物理" : "化学";
  const tips = useMemo(
    () =>
      subject === "physics"
        ? ["研究对象", "受力方向", "公式含义"]
        : ["反应条件", "平衡移动", "方程式关系"],
    [subject]
  );
  const ocrStepIndex = Math.min(3, Math.floor(ocrElapsedSeconds / 5));
  const ocrWaitMessage =
    ocrMode === "enhance"
      ? "正在补充整理图形信息，请稍等……"
      : ocrElapsedSeconds >= 20
        ? OCR_SLOW_MESSAGE
        : ocrElapsedSeconds >= 8
          ? OCR_RETRYING_MESSAGE
          : OCR_WAIT_MESSAGES[ocrStepIndex];
  const diagnosisButtonText = loading
    ? diagnosisElapsedSeconds >= 8
      ? DIAGNOSIS_RETRYING_MESSAGE
      : "正在生成错题诊断报告…"
    : "开始错题诊断";

  async function handleImageChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] || null;
    setOcrSuccess(false);
    setDiagramUnderstanding("");
    setIsDiagramQuestion(false);
    setOcrElapsedSeconds(0);
    clearDiagramSession();

    if (!file) {
      setImageFile(null);
      setImagePreview("");
      setOcrMessage(`没有选择图片。${uploadHelpText}`);
      return;
    }

    setOcrMessage("图片已准备好。普通题点自动识题；有图像、坐标图、装置图时点图形题。");

    try {
      const compressedFile = await compressImageIfNeeded(file);
      setImageFile(compressedFile);
      storeImageDataUrl(compressedFile, (dataUrl) => {
        setImagePreview(dataUrl);
        sessionStorage.setItem("latestQuestionImageDataUrl", dataUrl);
      });
    } catch {
      setImageFile(file);
      storeImageDataUrl(file, (dataUrl) => {
        setImagePreview(dataUrl);
        sessionStorage.setItem("latestQuestionImageDataUrl", dataUrl);
      });
    } finally {
      event.currentTarget.value = "";
    }
  }

  async function handleRecognizeImage(mode: OcrMode = "auto") {
    if (!imageFile) {
      setOcrMessage(`请先上传题目图片。${uploadHelpText}`);
      setOcrSuccess(false);
      return;
    }

    setOcrLoading(true);
    setOcrMode(mode);
    setOcrElapsedSeconds(0);
    setOcrMessage("");
    setOcrSuccess(false);

    try {
      const formData = new FormData();
      formData.append("image", imageFile);
      formData.append("recognitionMode", mode);

      const response = await fetch("/api/ocr", {
        method: "POST",
        body: formData
      });
      const data = await response.json() as OcrResponse;

      if (response.ok && data.success && data.extractedText) {
        const nextIsDiagramQuestion = mode === "enhance";
        const nextDiagramUnderstanding = nextIsDiagramQuestion ? (data.diagramUnderstanding || data.diagramDescription || "").trim() : "";
        const nextQuestion = nextIsDiagramQuestion
          ? mergeEnhancedQuestion(question, data.extractedText, nextDiagramUnderstanding)
          : data.extractedText;
        setQuestion(nextQuestion);
        setDiagramUnderstanding(nextDiagramUnderstanding);
        setIsDiagramQuestion(nextIsDiagramQuestion);
        storeDiagramSession(nextIsDiagramQuestion, nextDiagramUnderstanding, imagePreview);
        if (data.subjectGuess === "physics" || data.subjectGuess === "chemistry") {
          setSubject(data.subjectGuess);
        }
        setOcrSuccess(true);
        setOcrMessage(
          nextIsDiagramQuestion
            ? data.userMessage || "图形信息已补充，请检查是否完整。"
            : data.hasDiagramSuspected
              ? "这道题可能包含图形信息。如果图形会影响解题，请点“图形题”。"
              : getOcrSuccessMessage()
        );
        return;
      }

      setOcrMessage(getOcrFailureMessage());
    } catch {
      setOcrMessage(OCR_FINAL_NETWORK_MESSAGE);
    } finally {
      setOcrLoading(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!question.trim()) {
      setError("请先粘贴、输入或识别你的错题文字。");
      return;
    }

    setLoading(true);
    setDiagnosisElapsedSeconds(0);
    try {
      const response = await fetch("/api/diagnose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, grade, chapter, question, studentAnswer, stuckPoint, isDiagramQuestion, diagramDescription: diagramUnderstanding, diagramUnderstanding })
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "错题诊断失败，请稍后重试。");
      }

      const questionImagePreview = imagePreview || sessionStorage.getItem("latestQuestionImageDataUrl") || "";
      const diagramImagePreview = isDiagramQuestion ? sessionStorage.getItem("latestDiagramImageDataUrl") || questionImagePreview : "";
      const reportPayload = {
        ...data.report,
        grade: data.report?.grade || grade,
        isDiagramQuestion,
        diagramDescription: data.report?.diagramDescription || diagramUnderstanding,
        diagramUnderstanding: data.report?.diagramUnderstanding || diagramUnderstanding,
        questionImagePreview: isDiagramQuestion ? questionImagePreview : "",
        diagramImagePreview
      };

      sessionStorage.setItem("latestQuestionText", question);
      sessionStorage.setItem("latestIsDiagramQuestion", isDiagramQuestion ? "true" : "false");
      sessionStorage.setItem("latestDiagramDescription", diagramUnderstanding);
      sessionStorage.setItem("latestDiagramUnderstanding", diagramUnderstanding);
      sessionStorage.setItem("latestStudyReport", JSON.stringify(reportPayload));
      router.push("/report");
    } catch (err) {
      setError(err instanceof Error ? err.message : "错题诊断失败，请稍后重试。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppShell title="练会物化">
      <div className="lh-analysis-grid">
        <HeroCard />

        <form className="lh-card lh-upload-card" onSubmit={handleSubmit}>
          <div className="lh-section-head">
            <h2>上传错题，AI帮你诊断</h2>
            <p>支持手机相册图片，建议上传清晰题目截图</p>
          </div>

          <div className="lh-form-row">
            <div className="field">
              <label htmlFor="subject">科目</label>
              <select className="select" id="subject" value={subject} onChange={(event) => {
                const next = event.target.value as Subject;
                setSubject(next);
                setChapter("不确定");
              }}>
                <option value="physics">物理</option>
                <option value="chemistry">化学</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="chapter">章节</label>
              <select className="select" id="chapter" value={chapter} onChange={(event) => setChapter(event.target.value)}>
                {chapters[subject].map((item) => <option key={item}>{item}</option>)}
              </select>
            </div>
          </div>

          <div className="lh-grade-selector" aria-label="当前年级">
            <div>
              <strong>当前年级</strong>
              <p>系统会参考所选年级调整讲解深度和训练难度。</p>
            </div>
            <div className="lh-grade-options">
              {grades.map((item) => (
                <button
                  className={item === grade ? "active" : ""}
                  key={item}
                  onClick={() => setGrade(item)}
                  type="button"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="lh-upload-drop">
            <span className="lh-upload-icon">图</span>
            <strong>上传错题图片</strong>
            <p>先识别成可编辑文字，再开始诊断。</p>
            <label className="lh-primary-button" htmlFor="questionImage">上传错题图片</label>
            <input accept="image/*" className="lh-native-file-input" id="questionImage" onChange={handleImageChange} type="file" />
            <small className="lh-upload-help">{uploadHelpText}</small>
          </div>

          <div className="lh-recognize-row">
            <button className="lh-outline-button" disabled={!imageFile || ocrLoading} onClick={() => handleRecognizeImage("auto")} type="button">
              {ocrLoading && ocrMode === "auto" ? "正在整理题目内容…" : "尝试自动识题"}
            </button>
            <button className="lh-outline-button" disabled={!imageFile || ocrLoading} onClick={() => handleRecognizeImage("enhance")} type="button">
              {ocrLoading && ocrMode === "enhance" ? "正在判断图形…" : "图形题"}
            </button>
          </div>
          {ocrLoading ? <OcrWaitingCard message={ocrWaitMessage} stepIndex={ocrStepIndex} /> : null}
          {!ocrLoading && ocrMessage ? <p className={ocrSuccess ? "lh-success-note" : "lh-warning-note"}>{ocrMessage}</p> : null}

          <div className="field">
            <label htmlFor="question">粘贴或输入题目内容（支持公式、文字）</label>
            <textarea className="textarea" id="question" placeholder="把题干、选项、公式、图示文字描述和已知条件都放进来。" value={question} onChange={(event) => setQuestion(event.target.value)} />
          </div>

          {diagramUnderstanding ? (
            <div className="field">
              <label htmlFor="diagramUnderstanding">图形信息理解</label>
              <textarea className="textarea compact" id="diagramUnderstanding" value={diagramUnderstanding} onChange={(event) => setDiagramUnderstanding(event.target.value)} />
            </div>
          ) : null}

          <div className="field">
            <label htmlFor="studentAnswer">你当时是怎么做的？</label>
            <textarea className="textarea compact" id="studentAnswer" placeholder="写下你的答案、列式或错误思路。" value={studentAnswer} onChange={(event) => setStudentAnswer(event.target.value)} />
          </div>

          <div className="field">
            <label htmlFor="stuckPoint">你卡在哪一步？</label>
            <textarea className="textarea compact" id="stuckPoint" placeholder="例如：方向判断、受力分析、平衡移动、方程式配平。" value={stuckPoint} onChange={(event) => setStuckPoint(event.target.value)} />
          </div>

          {error ? <p className="mistake">{error}</p> : null}
          <button className="lh-primary-button" disabled={loading} type="submit">{diagnosisButtonText}</button>
        </form>

        <aside className="lh-card lh-preview-card">
          <div className="lh-section-head">
            <h2>题目预览</h2>
            <p>{ocrSuccess ? "请核对题目文字" : imageFile ? "等待整理或手动输入" : "还未上传图片"}</p>
          </div>
          {imagePreview ? (
            <div className={`image-preview-wrap${ocrLoading ? " scanning" : ""}`}>
              <img alt="题目图片预览" src={imagePreview} />
            </div>
          ) : (
            <div className="lh-empty-preview">上传后这里会显示题目缩略图</div>
          )}
          <div className="lh-tags">
            <span>{grade}</span>
            <span>{subjectName}</span>
            {isDiagramQuestion ? <span>图形题</span> : null}
            {tips.map((tip) => <span key={tip}>{tip}</span>)}
          </div>
          <label className="lh-outline-button" htmlFor="questionImage">重新上传</label>
        </aside>
      </div>
      <style jsx global>{`
        .lh-native-file-input {
          height: 1px;
          opacity: 0.01;
          overflow: hidden;
          position: absolute;
          width: 1px;
          z-index: -1;
        }
        .lh-upload-help {
          color: #64748b;
          display: block;
          font-size: 12px;
          line-height: 1.55;
          margin-top: 8px;
        }
        .lh-recognize-row {
          display: grid;
          gap: 10px;
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .lh-recognize-row .lh-outline-button {
          margin: 0;
        }
      `}</style>
    </AppShell>
  );
}

function OcrWaitingCard({ message, stepIndex }: { message: string; stepIndex: number }) {
  const steps = ["读题干", "核对公式", "整理文字"];

  return (
    <div className="ocr-wait-card">
      <div className="ocr-wait-head">
        <span className="ocr-pulse" />
        <div>
          <strong>正在整理题目内容，请稍等……</strong>
          <p>{message}</p>
        </div>
      </div>
      <div className="ocr-steps">
        {steps.map((step, index) => <span className={index <= Math.min(stepIndex, 2) ? "active" : ""} key={step}>{step}</span>)}
      </div>
    </div>
  );
}

function getOcrSuccessMessage() {
  return "请检查题干、选项和公式是否完整，确认后再开始诊断。";
}

function getOcrFailureMessage() {
  return OCR_FINAL_GENERIC_MESSAGE;
}

function mergeEnhancedQuestion(currentQuestion: string, extractedText: string, diagramUnderstanding: string) {
  if (!currentQuestion.trim()) return extractedText;
  if (!diagramUnderstanding.trim()) return extractedText || currentQuestion;
  if (currentQuestion.includes(diagramUnderstanding)) return currentQuestion;
  return `${currentQuestion.trim()}\n\n图形信息理解：\n${diagramUnderstanding.trim()}`;
}

function storeDiagramSession(isDiagramQuestion: boolean, diagramUnderstanding: string, imagePreview: string) {
  sessionStorage.setItem("latestIsDiagramQuestion", isDiagramQuestion ? "true" : "false");
  sessionStorage.setItem("latestDiagramDescription", diagramUnderstanding);
  sessionStorage.setItem("latestDiagramUnderstanding", diagramUnderstanding);

  if (isDiagramQuestion && imagePreview) {
    sessionStorage.setItem("latestDiagramImageDataUrl", imagePreview);
  } else {
    sessionStorage.removeItem("latestDiagramImageDataUrl");
  }
}

function clearDiagramSession() {
  sessionStorage.setItem("latestIsDiagramQuestion", "false");
  sessionStorage.removeItem("latestDiagramDescription");
  sessionStorage.removeItem("latestDiagramUnderstanding");
  sessionStorage.removeItem("latestDiagramImageDataUrl");
  sessionStorage.removeItem("latestQuestionImageDataUrl");
}

function storeImageDataUrl(file: File, onLoad: (dataUrl: string) => void) {
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === "string") {
      try {
        onLoad(reader.result);
      } catch {
        sessionStorage.removeItem("latestQuestionImageDataUrl");
      }
    }
  };
  reader.readAsDataURL(file);
}

async function compressImageIfNeeded(file: File) {
  if (file.size <= 800 * 1024 || !file.type.startsWith("image/")) return file;

  const bitmap = await createImageBitmap(file);
  const maxSide = 1280;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");

  if (!context) {
    bitmap.close();
    return file;
  }

  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  let quality = 0.78;
  let blob = await canvasToBlob(canvas, "image/jpeg", quality);

  while (blob.size > 800 * 1024 && quality > 0.52) {
    quality -= 0.08;
    blob = await canvasToBlob(canvas, "image/jpeg", quality);
  }

  if (blob.size >= file.size) return file;

  return new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), { type: blob.type });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("图片压缩失败"));
    }, type, quality);
  });
}
