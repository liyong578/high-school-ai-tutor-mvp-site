"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { getBrandConfig } from "@/lib/brand";

const chapters = {
  physics: ["不确定", "力与运动", "能量动量", "电场", "磁场", "电路", "实验"],
  chemistry: ["不确定", "化学反应原理", "化学平衡", "电化学", "离子反应", "氧化还原", "实验"]
};

type Subject = "physics" | "chemistry";

export default function AnalysisPage() {
  return (
    <Suspense fallback={<main className="container">正在加载...</main>}>
      <AnalysisContent />
    </Suspense>
  );
}

function AnalysisContent() {
  const brand = getBrandConfig();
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
  const [ocrMessage, setOcrMessage] = useState("");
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

  const subjectName = subject === "physics" ? "物理" : "化学";
  const tips = useMemo(
    () =>
      subject === "physics"
        ? ["写清研究对象", "保留你当时的错误列式", "标出卡在受力、方向还是公式"]
        : ["写清反应条件", "保留你当时的判断依据", "标出卡在平衡、电极还是方程式"],
    [subject]
  );

  function handleImageChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] || null;
    setImageFile(file);
    setOcrMessage(file ? "图片已上传。请点击“识别题目文字”，再检查识别结果。" : "");
  }

  async function handleRecognizeImage() {
    if (!imageFile) {
      setOcrMessage("请先上传题目图片。");
      return;
    }

    setOcrLoading(true);
    setOcrMessage("");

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
        setOcrMessage("请检查识别结果，确认无误后再开始错题诊断。");
        return;
      }

      setOcrMessage(data.message || "图片识别失败，请手动输入题目文字。");
    } catch {
      setOcrMessage("图片识别失败，请手动输入题目文字。");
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

      sessionStorage.setItem("latestStudyReport", JSON.stringify(data.report));
      router.push("/report");
    } catch (err) {
      setError(err instanceof Error ? err.message : "错题诊断失败，请稍后重试。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link className="brand" href="/">
            {brand.logoUrl ? <img alt={brand.appName} src={brand.logoUrl} style={{ borderRadius: 8, height: 32, objectFit: "contain", width: 32 }} /> : <span className="brand-mark">AI</span>}
            <span>{brand.appName}</span>
          </Link>
          <nav className="nav-links">
            <Link href="/">首页</Link>
            <Link href="/report">错题诊断报告</Link>
          </nav>
        </div>
      </header>

      <div className="container">
        <div className="report-header">
          <div>
            <p className="eyebrow">{subjectName}错题诊断</p>
            <h1>把错题、当时的做法和卡住点都交给陪练系统。</h1>
            <p className="lead">可以手动输入，也可以先上传图片识别成文字。确认文字无误后，再开始诊断。</p>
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
              <label htmlFor="questionImage">上传题目图片</label>
              <input
                accept="image/jpeg,image/png,image/webp"
                className="input"
                id="questionImage"
                onChange={handleImageChange}
                type="file"
              />
              {imagePreview ? (
                <img
                  alt="题目图片预览"
                  src={imagePreview}
                  style={{ border: "1px solid var(--line)", borderRadius: 8, maxHeight: 260, objectFit: "contain", width: "100%" }}
                />
              ) : null}
              <button className="button secondary" disabled={!imageFile || ocrLoading} onClick={handleRecognizeImage} type="button">
                {ocrLoading ? "正在识别..." : "识别题目文字"}
              </button>
              {ocrMessage ? <p className="hint-box">{ocrMessage}</p> : null}
            </div>

            <div className="field">
              <label htmlFor="question">粘贴/输入你的错题</label>
              <textarea
                className="textarea"
                id="question"
                placeholder="把题干、选项、图像文字描述、已知条件都粘贴进来。图片识别结果也会填到这里。"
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
              {loading ? "正在诊断错因..." : "开始错题诊断"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
