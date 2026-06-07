"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import HeroCard from "@/components/HeroCard";

const chapters = {
  physics: ["不确定", "力与运动", "能量动量", "电场", "磁场", "电路", "实验"],
  chemistry: ["不确定", "化学反应原理", "化学平衡", "电化学", "离子反应", "氧化还原", "实验"]
};

const OCR_WAIT_MESSAGES = [
  "陪练老师正在读题干…",
  "正在辨认公式、选项和图示…",
  "正在把图片整理成可修改文字…",
  "马上好了，请稍等一下…"
];
const OCR_RETRYING_MESSAGE = "AI识题服务连接波动，系统正在自动重试。";
const OCR_SLOW_MESSAGE = "这张图有点费眼睛，可以继续等，也可以先手动输入题目文字。";
const OCR_FINAL_NETWORK_MESSAGE = "自动识题暂时不稳定，你可以手动输入题干、选项和公式，仍可继续生成诊断报告。";
const OCR_FINAL_GENERIC_MESSAGE = "图片识别失败，请重新上传清晰图片，或手动输入题目文字。";
const OCR_TIMEOUT_MESSAGE = "图片识别响应较慢，请稍后重试或手动输入题目文字。";
const DIAGNOSIS_RETRYING_MESSAGE = "AI服务连接波动，正在自动重试一次……";

type Subject = "physics" | "chemistry";
type OcrMode = "auto" | "vision";

type OcrResponse = {
  success?: boolean;
  extractedText?: string;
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
  const [chapter, setChapter] = useState("不确定");
  const [question, setQuestion] = useState("");
  const [studentAnswer, setStudentAnswer] = useState("");
  const [stuckPoint, setStuckPoint] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrMode, setOcrMode] = useState<OcrMode>("auto");
  const [ocrElapsedSeconds, setOcrElapsedSeconds] = useState(0);
  const [ocrMessage, setOcrMessage] = useState("");
  const [ocrSuccess, setOcrSuccess] = useState(false);
  const [canUseVisionSupplement, setCanUseVisionSupplement] = useState(false);
  const [loading, setLoading] = useState(false);
  const [diagnosisElapsedSeconds, setDiagnosisElapsedSeconds] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!imageFile) {
      setImagePreview("");
      return;
    }

    const previewUrl = URL.createObjectURL(imageFile);
    setImagePreview(previewUrl);

    return () => URL.revokeObjectURL(previewUrl);
  }, [imageFile]);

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
    ocrMode === "vision"
      ? "正在用视觉模型补充识别，适合图形题或 OCR 不完整的情况…"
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
    setCanUseVisionSupplement(false);
    setOcrElapsedSeconds(0);

    if (!file) {
      setImageFile(null);
      setOcrMessage("");
      return;
    }

    setOcrMessage("图片已准备好，点击“尝试自动识题”。");

    try {
      const compressedFile = await compressImageIfNeeded(file);
      setImageFile(compressedFile);
      setOcrMessage("图片已准备好，点击“尝试自动识题”。");
    } catch {
      setImageFile(file);
      setOcrMessage("图片已准备好，点击“尝试自动识题”。");
    }
  }

  async function handleRecognizeImage(mode: OcrMode = "auto") {
    if (!imageFile) {
      setOcrMessage("请先上传题目图片。");
      setOcrSuccess(false);
      setCanUseVisionSupplement(false);
      return;
    }

    setOcrLoading(true);
    setOcrMode(mode);
    setOcrElapsedSeconds(0);
    setOcrMessage("");
    setOcrSuccess(false);
    if (mode === "auto") setCanUseVisionSupplement(false);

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
        setQuestion(data.extractedText);
        if (data.subjectGuess === "physics" || data.subjectGuess === "chemistry") {
          setSubject(data.subjectGuess);
        }
        setOcrSuccess(true);
        setCanUseVisionSupplement(data.provider === "tencent" && !data.fallbackUsed);
        setOcrMessage(getOcrSuccessMessage(data));
        return;
      }

      setCanUseVisionSupplement(false);
      setOcrMessage(getOcrFailureMessage(data));
    } catch {
      setCanUseVisionSupplement(false);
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
        body: JSON.stringify({ subject, chapter, question, studentAnswer, stuckPoint })
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "错题诊断失败，请稍后重试。");
      }

      sessionStorage.setItem("latestQuestionText", question);
      sessionStorage.setItem("latestStudyReport", JSON.stringify(data.report));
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
            <p>支持 JPG / PNG / WEBP，建议上传清晰题目截图</p>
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

          <div className="lh-upload-drop">
            <span className="lh-upload-icon">图</span>
            <strong>上传错题图片</strong>
            <p>先识别成可编辑文字，再开始诊断。</p>
            <label className="lh-primary-button" htmlFor="questionImage">上传错题图片</label>
            <input accept="image/jpeg,image/png,image/webp" id="questionImage" onChange={handleImageChange} style={{ display: "none" }} type="file" />
          </div>

          <button className="lh-outline-button" disabled={!imageFile || ocrLoading} onClick={() => handleRecognizeImage("auto")} type="button">
            {ocrLoading && ocrMode === "auto" ? "正在识别题目图片…" : "尝试自动识题"}
          </button>
          {canUseVisionSupplement && !ocrLoading ? (
            <button className="lh-outline-button" disabled={!imageFile} onClick={() => handleRecognizeImage("vision")} type="button">
              识别不完整？用视觉模型补充识别
            </button>
          ) : null}
          {ocrLoading ? <OcrWaitingCard message={ocrWaitMessage} stepIndex={ocrStepIndex} /> : null}
          {!ocrLoading && ocrMessage ? <p className={ocrSuccess ? "lh-success-note" : "lh-warning-note"}>{ocrMessage}</p> : null}

          <div className="field">
            <label htmlFor="question">粘贴或输入题目内容（支持公式、文字）</label>
            <textarea className="textarea" id="question" placeholder="把题干、选项、公式、图示文字描述和已知条件都放进来。" value={question} onChange={(event) => setQuestion(event.target.value)} />
          </div>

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
            <p>{ocrSuccess ? "识别成功" : imageFile ? "等待识别或手动输入" : "还未上传图片"}</p>
          </div>
          {imagePreview ? (
            <div className={`image-preview-wrap${ocrLoading ? " scanning" : ""}`}>
              <img alt="题目图片预览" src={imagePreview} />
            </div>
          ) : (
            <div className="lh-empty-preview">上传后这里会显示题目缩略图</div>
          )}
          <div className="lh-tags">
            <span>{subjectName}</span>
            {tips.map((tip) => <span key={tip}>{tip}</span>)}
          </div>
          <label className="lh-outline-button" htmlFor="questionImage">重新上传</label>
        </aside>
      </div>
    </AppShell>
  );
}

function OcrWaitingCard({ message, stepIndex }: { message: string; stepIndex: number }) {
  const steps = ["读题干", "识别公式", "整理文字"];

  return (
    <div className="ocr-wait-card">
      <div className="ocr-wait-head">
        <span className="ocr-pulse" />
        <div>
          <strong>正在识别题目图片，通常需要 5-20 秒……</strong>
          <p>{message}</p>
        </div>
      </div>
      <div className="ocr-steps">
        {steps.map((step, index) => <span className={index <= Math.min(stepIndex, 2) ? "active" : ""} key={step}>{step}</span>)}
      </div>
    </div>
  );
}

function getOcrSuccessMessage(data: OcrResponse) {
  const seconds = typeof data.durationMs === "number" && data.durationMs > 0 ? `（${Math.round(data.durationMs / 1000)} 秒）` : "";

  if (data.provider === "tencent" && !data.fallbackUsed && data.quality === "medium") {
    return `快速OCR识别完成${seconds}，请检查公式和选项是否完整。`;
  }

  if (data.provider === "tencent" && !data.fallbackUsed) {
    return `快速OCR识别成功${seconds}，请检查题目文字是否完整。`;
  }

  if (data.fallbackUsed) {
    return `OCR识别不完整，已使用视觉模型补充识别${seconds}，请检查识别结果后再开始错题诊断。`;
  }

  if (data.provider === "bestopenapi") {
    return `视觉模型识别成功${seconds}，请检查识别结果，确认无误后再开始错题诊断。`;
  }

  return `识别成功${seconds}，请检查识别结果，确认无误后再开始错题诊断。`;
}

function getOcrFailureMessage(data: { errorType?: string; message?: string }) {
  if (data.errorType === "network_fetch_failed") return OCR_FINAL_NETWORK_MESSAGE;
  if (data.errorType === "timeout_error") return OCR_TIMEOUT_MESSAGE;
  return data.message || OCR_FINAL_GENERIC_MESSAGE;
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
