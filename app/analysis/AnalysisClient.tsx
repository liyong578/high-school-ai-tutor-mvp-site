"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";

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
const OCR_SLOW_MESSAGE = "这张图有点费眼睛，可以继续等，也可以先手动输入题目文字。";

type Subject = "physics" | "chemistry";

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
  const [ocrElapsedSeconds, setOcrElapsedSeconds] = useState(0);
  const [ocrMessage, setOcrMessage] = useState("");
  const [ocrSuccess, setOcrSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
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
    if (!ocrLoading) {
      return;
    }

    const startedAt = Date.now();
    setOcrElapsedSeconds(0);
    const timer = window.setInterval(() => {
      setOcrElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [ocrLoading]);

  const subjectName = subject === "physics" ? "物理" : "化学";
  const tips = useMemo(
    () =>
      subject === "physics"
        ? ["写清研究对象", "保留你当时的错误列式", "标出卡在受力、方向还是公式"]
        : ["写清反应条件", "保留你当时的判断依据", "标出卡在平衡、电极还是方程式"],
    [subject]
  );
  const ocrStepIndex = Math.min(3, Math.floor(ocrElapsedSeconds / 5));
  const ocrWaitMessage = ocrElapsedSeconds >= 20 ? OCR_SLOW_MESSAGE : OCR_WAIT_MESSAGES[ocrStepIndex];

  async function handleImageChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] || null;
    setOcrSuccess(false);
    setOcrElapsedSeconds(0);

    if (!file) {
      setImageFile(null);
      setOcrMessage("");
      return;
    }

    setOcrMessage("图片已准备好，点击“开始识别图片”。");

    try {
      const compressedFile = await compressImageIfNeeded(file);
      setImageFile(compressedFile);
      setOcrMessage("图片已准备好，点击“开始识别图片”。");
    } catch {
      setImageFile(file);
      setOcrMessage("图片已准备好，点击“开始识别图片”。");
    }
  }

  async function handleRecognizeImage() {
    if (!imageFile) {
      setOcrMessage("请先上传题目图片。");
      setOcrSuccess(false);
      return;
    }

    setOcrLoading(true);
    setOcrElapsedSeconds(0);
    setOcrMessage("");
    setOcrSuccess(false);

    try {
      const formData = new FormData();
      formData.append("image", imageFile);

      const response = await fetch("/api/ocr", {
        method: "POST",
        body: formData
      });
      const data = await response.json();

      if (response.ok && data.success && data.extractedText) {
        setQuestion(data.extractedText);
        if (data.subjectGuess === "physics" || data.subjectGuess === "chemistry") {
          setSubject(data.subjectGuess);
        }
        setOcrSuccess(true);
        setOcrMessage("请检查识别结果，确认无误后再开始错题诊断。");
        return;
      }

      setOcrMessage(data.message || "图片识别失败，请重新上传清晰图片，或手动输入题目文字。");
    } catch {
      setOcrMessage("图片识别失败，请重新上传清晰图片，或手动输入题目文字。");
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
    <div className="container">
      <div className="report-header">
        <div>
          <p className="eyebrow">{subjectName}错题诊断</p>
          <h1>把错题、当时的做法和卡住点都交给陪练系统。</h1>
          <p className="lead">可以手动输入，也可以先上传图片让视觉模型识别成文字。确认文字无误后，再开始诊断。</p>
        </div>
      </div>

      <section className="form-wrap">
        <aside className="card panel">
          <h2>填写建议</h2>
          <div className="flow-list">
            {tips.map((tip, index) => (
              <div className="flow-item" key={tip}>
                <span className="number">{index + 1}</span>
                <strong>{tip}</strong>
              </div>
            ))}
          </div>
          <div className="hint-box" style={{ marginTop: 18 }}>
            图片不会被直接诊断。请先识别成可编辑文本，检查识别结果，确认无误后再开始错题诊断。
          </div>
        </aside>

        <form className="card panel" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="subject">科目选择</label>
            <select
              className="select"
              id="subject"
              value={subject}
              onChange={(event) => {
                const next = event.target.value as Subject;
                setSubject(next);
                setChapter("不确定");
              }}
            >
              <option value="physics">物理</option>
              <option value="chemistry">化学</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="chapter">章节方向</label>
            <select className="select" id="chapter" value={chapter} onChange={(event) => setChapter(event.target.value)}>
              {chapters[subject].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>入口二：拍照识题</label>
            <label className="button secondary" htmlFor="questionImage" style={{ width: "fit-content" }}>
              上传图片并自动识题
            </label>
            <input
              accept="image/jpeg,image/png,image/webp"
              id="questionImage"
              onChange={handleImageChange}
              style={{ display: "none" }}
              type="file"
            />
            {imagePreview ? (
              <div className={`image-preview-wrap${ocrLoading ? " scanning" : ""}`}>
                <img alt="题目图片预览" src={imagePreview} />
              </div>
            ) : null}
            <button className="button secondary" disabled={!imageFile || ocrLoading} onClick={handleRecognizeImage} type="button">
              {ocrLoading ? "陪练正在读题…" : "开始识别图片"}
            </button>
            {ocrLoading ? <OcrWaitingCard message={ocrWaitMessage} stepIndex={ocrStepIndex} /> : null}
            {!ocrLoading && ocrMessage ? <p className={ocrSuccess ? "hint-box" : "mistake"} style={{ whiteSpace: "pre-line" }}>{ocrMessage}</p> : null}
          </div>

          <div className="field">
            <label htmlFor="question">入口一：手动输入错题</label>
            {ocrSuccess ? <p className="hint-box">请检查识别结果，确认无误后再开始错题诊断。</p> : null}
            <textarea
              className="textarea"
              id="question"
              placeholder="粘贴/输入你的错题。把题干、选项、图像文字描述、已知条件都放进来。图片识别结果也会填到这里，确认后可以手动修改。"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="studentAnswer">你当时是怎么做的？</label>
            <textarea
              className="textarea"
              id="studentAnswer"
              placeholder="写下你当时的答案、列式、判断依据或错误思路。"
              value={studentAnswer}
              onChange={(event) => setStudentAnswer(event.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="stuckPoint">你卡在哪一步？</label>
            <textarea
              className="textarea"
              id="stuckPoint"
              placeholder="例如：不知道选哪个公式、方向总判断反、平衡移动不会看条件。"
              value={stuckPoint}
              onChange={(event) => setStuckPoint(event.target.value)}
            />
          </div>

          {error ? <p className="mistake">{error}</p> : null}
          <button className="button" disabled={loading} type="submit">
            {loading ? "正在生成错题诊断报告……" : "开始错题诊断"}
          </button>
        </form>
      </section>
    </div>
  );
}

function OcrWaitingCard({ message, stepIndex }: { message: string; stepIndex: number }) {
  const steps = ["读题干", "识别公式", "整理文字"];

  return (
    <div className="ocr-wait-card">
      <div className="ocr-wait-head">
        <span className="ocr-pulse" />
        <div>
          <strong>正在识别题目</strong>
          <p>{message}</p>
        </div>
      </div>
      <div className="ocr-steps">
        {steps.map((step, index) => (
          <span className={index <= Math.min(stepIndex, 2) ? "active" : ""} key={step}>{step}</span>
        ))}
      </div>
    </div>
  );
}

async function compressImageIfNeeded(file: File) {
  if (file.size <= 800 * 1024 || !file.type.startsWith("image/")) {
    return file;
  }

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

  if (blob.size >= file.size) {
    return file;
  }

  return new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), { type: blob.type });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("图片压缩失败"));
      }
    }, type, quality);
  });
}
