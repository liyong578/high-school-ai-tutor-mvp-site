"use client";

import { ChangeEvent, FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import type { Grade } from "@/lib/types";

type Subject = "physics" | "chemistry";
type OcrMode = "auto" | "enhance";

type OcrResponse = {
  success?: boolean;
  extractedText?: string;
  enhancedText?: string;
  diagramDescription?: string;
  diagramUnderstanding?: string;
  subjectGuess?: "physics" | "chemistry" | "unknown";
  userMessage?: string;
  message?: string;
  errorType?: string;
};

type AuthStatusResponse = {
  success?: boolean;
  authorized?: boolean;
};

const grades: Grade[] = ["高一", "高二", "高三"];
const uploadHelpText = "如果点击后无法打开相册，请复制当前链接到手机自带浏览器中打开。";

export default function HomeDiagnosisCard() {
  const router = useRouter();
  const [subject, setSubject] = useState<Subject>("physics");
  const [grade, setGrade] = useState<Grade>("高二");
  const [question, setQuestion] = useState("");
  const [studentAnswer, setStudentAnswer] = useState("");
  const [stuckPoint, setStuckPoint] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageName, setImageName] = useState("");
  const [imagePreview, setImagePreview] = useState("");
  const [imageCompressionMs, setImageCompressionMs] = useState(0);
  const [originalImageBytes, setOriginalImageBytes] = useState(0);
  const [diagramUnderstanding, setDiagramUnderstanding] = useState("");
  const [isDiagramQuestion, setIsDiagramQuestion] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrMode, setOcrMode] = useState<OcrMode>("auto");
  const [diagnosisLoading, setDiagnosisLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function goToAccess() {
    router.push(`/access?next=${encodeURIComponent("/")}`);
  }

  async function ensureAuthorized() {
    try {
      const response = await fetch("/api/auth/status", { cache: "no-store" });
      const data = await response.json() as AuthStatusResponse;
      return Boolean(response.ok && data.authorized);
    } catch {
      return false;
    }
  }

  async function handleImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] || null;

    setDiagramUnderstanding("");
    setIsDiagramQuestion(false);
    clearDiagramSession();

    if (!file) {
      setImageFile(null);
      setImageName("");
      setImagePreview("");
      setImageCompressionMs(0);
      setOriginalImageBytes(0);
      setMessage("");
      setError(`没有选择图片。${uploadHelpText}`);
      return;
    }

    setImageName(file.name || "已选择图片");
    setOriginalImageBytes(file.size);
    setMessage("图片已准备好。普通题点自动识题；有图像、坐标图、装置图时点图形题。");
    setError("");

    const compressionStartedAt = performance.now();

    try {
      const compressedFile = await compressImageIfNeeded(file);
      setImageCompressionMs(Math.round(performance.now() - compressionStartedAt));
      setImageFile(compressedFile);
      storeImageDataUrl(compressedFile, (dataUrl) => {
        setImagePreview(dataUrl);
        safeSetSessionItem("latestQuestionImageDataUrl", dataUrl);
      });
    } catch {
      setImageCompressionMs(Math.round(performance.now() - compressionStartedAt));
      setImageFile(file);
      storeImageDataUrl(file, (dataUrl) => {
        setImagePreview(dataUrl);
        safeSetSessionItem("latestQuestionImageDataUrl", dataUrl);
      });
    } finally {
      event.currentTarget.value = "";
    }
  }

  async function handleRecognizeImage(mode: OcrMode = "auto") {
    if (!imageFile) {
      setError(`请先上传错题图片。${uploadHelpText}`);
      return;
    }

    const authorized = await ensureAuthorized();
    if (!authorized) {
      setMessage("请先填写学生信息和体验码，通过后即可识别错题图片。");
      goToAccess();
      return;
    }

    setOcrLoading(true);
    setOcrMode(mode);
    setError("");
    setMessage(mode === "enhance" ? "正在补充判断图形信息，请稍等……" : "正在整理题目内容，请稍等……");

    try {
      const formData = new FormData();
      formData.append("image", imageFile);
      formData.append("recognitionMode", mode);
      formData.append("imageCompressionMs", String(imageCompressionMs));
      formData.append("originalImageBytes", String(originalImageBytes));

      const response = await fetch("/api/ocr", {
        method: "POST",
        body: formData
      });
      const data = await response.json() as OcrResponse;

      if (response.status === 401 || data.errorType === "auth_required") {
        setMessage("请先填写学生信息和体验码，通过后即可识别错题图片。");
        goToAccess();
        return;
      }

      if (!response.ok || !data.success || !data.extractedText) {
        throw new Error(data.message || "题目内容未能完整提取，你可以手动输入题干、选项和公式。");
      }

      const nextIsDiagramQuestion = mode === "enhance";
      const nextDiagramUnderstanding = nextIsDiagramQuestion ? (data.diagramUnderstanding || data.diagramDescription || "").trim() : "";
      setIsDiagramQuestion(nextIsDiagramQuestion);
      setDiagramUnderstanding(nextDiagramUnderstanding);
      storeDiagramSession(nextIsDiagramQuestion, nextDiagramUnderstanding, imagePreview);
      setQuestion(nextIsDiagramQuestion ? mergeEnhancedQuestion(question, data.extractedText, nextDiagramUnderstanding) : data.extractedText);
      if (data.subjectGuess === "physics" || data.subjectGuess === "chemistry") {
        setSubject(data.subjectGuess);
      }
      setMessage(nextIsDiagramQuestion ? data.userMessage || "图形信息已补充，请检查是否完整。" : "请检查题干、选项和公式是否完整，确认后再开始诊断。");
    } catch (err) {
      setError(err instanceof Error ? err.message : "题目内容未能完整提取，你可以手动输入题干、选项和公式。");
      setMessage("");
    } finally {
      setOcrLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!question.trim()) {
      setError("请先上传识别图片，或粘贴/输入题目内容。");
      return;
    }

    setDiagnosisLoading(true);
    setMessage("正在生成错题诊断报告……");

    try {
      const response = await fetch("/api/diagnose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject,
          grade,
          chapter: "不确定",
          question,
          studentAnswer,
          stuckPoint,
          isDiagramQuestion,
          diagramDescription: diagramUnderstanding,
          diagramUnderstanding
        })
      });
      const data = await response.json();

      if (response.status === 401 || data.errorType === "auth_required") {
        setMessage("请先填写学生信息和体验码，通过后即可生成诊断报告。");
        goToAccess();
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(data.message || "错题诊断失败，请稍后重试。");
      }

      const reportPayload = {
        ...data.report,
        grade: data.report?.grade || grade,
        isDiagramQuestion,
        diagramDescription: data.report?.diagramDescription || diagramUnderstanding,
        diagramUnderstanding: data.report?.diagramUnderstanding || diagramUnderstanding,
        questionImagePreview: "",
        diagramImagePreview: ""
      };

      safeSetSessionItem("latestQuestionText", question);
      safeSetSessionItem("latestIsDiagramQuestion", isDiagramQuestion ? "true" : "false");
      safeSetSessionItem("latestDiagramDescription", diagramUnderstanding);
      safeSetSessionItem("latestDiagramUnderstanding", diagramUnderstanding);
      safeSetSessionItem("latestStudyReport", JSON.stringify(reportPayload));
      router.push("/report");
    } catch (err) {
      setError(err instanceof Error ? err.message : "错题诊断失败，请稍后重试。");
      setMessage("");
    } finally {
      setDiagnosisLoading(false);
    }
  }

  return (
    <form className="lh-card lh-upload-home-card" id="diagnosis-upload-area" onSubmit={handleSubmit}>
      <div className="lh-section-head">
        <h2>上传错题，AI帮你诊断</h2>
        <p>支持手机相册图片，也可以直接粘贴题目文字</p>
      </div>

      <div className="lh-form-row">
        <div className="field">
          <label htmlFor="homeSubject">科目</label>
          <select className="select" id="homeSubject" value={subject} onChange={(event) => setSubject(event.target.value as Subject)}>
            <option value="physics">物理</option>
            <option value="chemistry">化学</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="homeGrade">当前年级</label>
          <select className="select" id="homeGrade" value={grade} onChange={(event) => setGrade(event.target.value as Grade)}>
            {grades.map((item) => <option key={item}>{item}</option>)}
          </select>
        </div>
      </div>

      <div className="lh-upload-zone">
        <span className="lh-upload-icon">图</span>
        <strong>上传错题图片</strong>
        <p>{imageName || "识别后会先变成可修改文字，再开始诊断。"}</p>
        {imagePreview ? (
          <div className="lh-home-image-preview">
            <img alt="错题图片预览" src={imagePreview} />
          </div>
        ) : null}
        <label
          className="lh-primary-button lh-file-upload-label"
          htmlFor="homeQuestionImage"
          style={{
            fontSize: "15px",
            minHeight: "40px",
            padding: "0 16px"
          }}
        >上传错题图片</label>
        <input accept="image/*" className="lh-native-file-input" id="homeQuestionImage" onChange={handleImageChange} type="file" />
        <small className="lh-upload-help">{uploadHelpText}</small>
      </div>

      <div style={{ display: "grid", gap: "10px", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", marginBottom: "12px", marginTop: "2px" }}>
        <button
          className="lh-outline-button"
          disabled={!imageFile || ocrLoading}
          onClick={() => handleRecognizeImage("auto")}
          style={{
            background: "linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)",
            border: "1px solid #60a5fa",
            boxShadow: "0 10px 22px rgba(37, 99, 235, 0.14)",
            color: "#1d4ed8",
            fontWeight: 950,
            marginBottom: 0,
            marginTop: 0,
            minHeight: "44px",
            padding: "0 10px"
          }}
          type="button"
        >
          {ocrLoading && ocrMode === "auto" ? "正在快速识题……" : "尝试自动识题"}
        </button>
        <button
          className="lh-outline-button"
          disabled={!imageFile || ocrLoading}
          onClick={() => handleRecognizeImage("enhance")}
          style={{
            background: "linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)",
            border: "1px solid #34d399",
            boxShadow: "0 10px 22px rgba(16, 185, 129, 0.14)",
            color: "#047857",
            fontWeight: 950,
            marginBottom: 0,
            marginTop: 0,
            minHeight: "44px",
            padding: "0 10px"
          }}
          type="button"
        >
          {ocrLoading && ocrMode === "enhance" ? "正在判断图形……" : "图形题"}
        </button>
      </div>

      <div className="field">
        <label htmlFor="homeQuestion">粘贴或输入题目内容</label>
        <textarea
          className="textarea"
          id="homeQuestion"
          placeholder="把题干、选项、公式、图示文字描述和已知条件放进来。"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor="homeStudentAnswer">你当时是怎么做的？</label>
        <textarea
          className="textarea compact"
          id="homeStudentAnswer"
          placeholder="写下你的答案、列式或错误思路。"
          value={studentAnswer}
          onChange={(event) => setStudentAnswer(event.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor="homeStuckPoint">你卡在哪一步？</label>
        <textarea
          className="textarea compact"
          id="homeStuckPoint"
          placeholder="例如：方向判断、受力分析、平衡移动、方程式配平。"
          value={stuckPoint}
          onChange={(event) => setStuckPoint(event.target.value)}
        />
      </div>

      {message ? <p className="lh-success-note">{message}</p> : null}
      {error ? <p className="mistake">{error}</p> : null}

      <button className="lh-primary-button" disabled={diagnosisLoading} type="submit">
        {diagnosisLoading ? "正在生成错题诊断报告……" : "开始诊断"}
      </button>
      <style jsx global>{`
        .lh-file-upload-label {
          position: relative;
          z-index: 1;
        }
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
          max-width: 280px;
        }
        .lh-home-image-preview {
          border: 1px solid #dbeafe;
          border-radius: 8px;
          margin: 8px auto 12px;
          max-height: 180px;
          max-width: min(320px, 100%);
          overflow: hidden;
          width: 100%;
        }
        .lh-home-image-preview img {
          display: block;
          height: 100%;
          image-orientation: from-image;
          max-height: 180px;
          object-fit: contain;
          width: 100%;
        }
      `}</style>
    </form>
  );
}

function mergeEnhancedQuestion(currentQuestion: string, extractedText: string, diagramUnderstanding: string) {
  if (!currentQuestion.trim()) return extractedText;
  if (!diagramUnderstanding.trim()) return extractedText || currentQuestion;
  if (currentQuestion.includes(diagramUnderstanding)) return currentQuestion;
  return `${currentQuestion.trim()}\n\n图形信息理解：\n${diagramUnderstanding.trim()}`;
}

function storeDiagramSession(isDiagramQuestion: boolean, diagramUnderstanding: string, imagePreview: string) {
  safeSetSessionItem("latestIsDiagramQuestion", isDiagramQuestion ? "true" : "false");
  safeSetSessionItem("latestDiagramDescription", diagramUnderstanding);
  safeSetSessionItem("latestDiagramUnderstanding", diagramUnderstanding);

  if (isDiagramQuestion && imagePreview) {
    safeSetSessionItem("latestDiagramImageDataUrl", imagePreview);
  } else {
    sessionStorage.removeItem("latestDiagramImageDataUrl");
  }
}

function clearDiagramSession() {
  safeSetSessionItem("latestIsDiagramQuestion", "false");
  sessionStorage.removeItem("latestDiagramDescription");
  sessionStorage.removeItem("latestDiagramUnderstanding");
  sessionStorage.removeItem("latestDiagramImageDataUrl");
  sessionStorage.removeItem("latestQuestionImageDataUrl");
}

function storeImageDataUrl(file: File, onLoad: (dataUrl: string) => void) {
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === "string") {
      onLoad(reader.result);
    }
  };
  reader.readAsDataURL(file);
}

function safeSetSessionItem(key: string, value: string) {
  try {
    sessionStorage.removeItem(key);
    sessionStorage.setItem(key, value);
  } catch {
    sessionStorage.removeItem(key);
  }
}

async function compressImageIfNeeded(file: File) {
  if (!file.type.startsWith("image/") || file.size <= 800 * 1024) return file;

  const image = await loadImageFromFile(file);
  const maxSide = 1280;
  const sourceWidth = Math.max(1, image.naturalWidth || image.width);
  const sourceHeight = Math.max(1, image.naturalHeight || image.height);
  const scale = Math.min(1, maxSide / Math.max(sourceWidth, sourceHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sourceWidth * scale));
  canvas.height = Math.max(1, Math.round(sourceHeight * scale));
  const context = canvas.getContext("2d");

  if (!context) return file;

  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  let quality = 0.78;
  let blob = await canvasToBlob(canvas, "image/jpeg", quality);

  while (blob.size > 800 * 1024 && quality > 0.52) {
    quality -= 0.08;
    blob = await canvasToBlob(canvas, "image/jpeg", quality);
  }

  return new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), { type: blob.type || "image/jpeg" });
}

function loadImageFromFile(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("图片读取失败"));
    };
    image.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("图片压缩失败"));
    }, type, quality);
  });
}
