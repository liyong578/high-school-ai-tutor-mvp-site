"use client";

import { useRouter, useSearchParams } from "next/navigation";
import type { CSSProperties } from "react";
import { Suspense, useState } from "react";

const grades = ["高一", "高二", "高三", "初三", "其他"];

const fieldStyle: CSSProperties = {
  alignItems: "center",
  color: "#1e293b",
  display: "grid",
  fontSize: "13px",
  fontWeight: 900,
  gap: "5px",
  gridTemplateColumns: "68px minmax(0, 320px)",
  width: "100%"
};

const inputStyle: CSSProperties = {
  background: "#ffffff",
  border: "1px solid #cfe0f5",
  borderRadius: "7px",
  color: "#0f172a",
  maxWidth: "320px",
  minHeight: "32px",
  outline: "none",
  padding: "0 9px",
  width: "100%"
};

export default function AccessPage() {
  return (
    <Suspense fallback={<main className="access-page">正在加载...</main>}>
      <AccessForm />
    </Suspense>
  );
}

function AccessForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") || "/analysis";
  const [phone, setPhone] = useState("");
  const [studentName, setStudentName] = useState("");
  const [grade, setGrade] = useState("高二");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, studentName, grade, code })
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "体验码验证失败，请重新填写。 ");
      }

      setMessage(data.message || "验证通过。 ");
      router.replace(next.startsWith("/") ? next : "/analysis");
    } catch (err) {
      setError(err instanceof Error ? err.message : "体验码验证失败，请重新填写。 ");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="access-page">
      <section className="access-card">
        <div
          className="access-brand"
          style={{
            background: "linear-gradient(135deg, rgba(224, 242, 254, 0.76) 0%, rgba(236, 253, 245, 0.7) 100%)",
            border: "1px solid rgba(191, 219, 254, 0.86)",
            borderRadius: "10px",
            marginBottom: "14px",
            padding: "14px 16px",
            position: "relative"
          }}
        >
          <span
            aria-hidden="true"
            style={{
              background: "linear-gradient(180deg, #10B981 0%, #2563EB 100%)",
              borderRadius: "999px",
              height: "34px",
              left: "0",
              position: "absolute",
              top: "18px",
              width: "6px"
            }}
          />
          <div>
            <p
              style={{
                background: "linear-gradient(90deg, #047857 0%, #0f766e 42%, #1d4ed8 100%)",
                backgroundClip: "text",
                color: "transparent",
                fontSize: "28px",
                fontWeight: 950,
                letterSpacing: "0.06em",
                lineHeight: 1.18,
                margin: "0 0 7px",
                WebkitBackgroundClip: "text"
              }}
            >练会 AI 错因陪练系统</p>
            <h1 style={{ fontSize: "22px", lineHeight: 1.16, margin: 0 }}>进入练会物化内测</h1>
          </div>
        </div>
        <p className="access-subtitle">请填写学生信息和体验码。验证通过后即可上传错题、识别图片并生成诊断报告。</p>

        <form
          className="access-form"
          onSubmit={handleSubmit}
          style={{ display: "grid", gap: "8px", marginTop: "10px" }}
        >
          <label style={fieldStyle}>
            手机号：
            <input inputMode="numeric" maxLength={11} onChange={(event) => setPhone(event.target.value)} placeholder="请输入 11 位手机号" style={inputStyle} value={phone} />
          </label>
          <label style={fieldStyle}>
            学生姓名：
            <input onChange={(event) => setStudentName(event.target.value)} placeholder="例如：小明" style={inputStyle} value={studentName} />
          </label>
          <label style={fieldStyle}>
            年级：
            <select onChange={(event) => setGrade(event.target.value)} style={inputStyle} value={grade}>
              {grades.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label style={fieldStyle}>
            体验码：
            <input onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="请输入体验码" style={inputStyle} value={code} />
          </label>

          {error ? <p className="access-error">{error}</p> : null}
          {message ? <p className="access-success">{message}</p> : null}

          <button
            disabled={loading}
            style={{
              alignItems: "center",
              background: "linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)",
              border: 0,
              borderRadius: "8px",
              boxShadow: "0 8px 16px rgba(37, 99, 235, 0.18)",
              color: "#fff",
              cursor: loading ? "not-allowed" : "pointer",
              display: "inline-flex",
              fontSize: "14px",
              fontWeight: 950,
              justifyContent: "center",
              justifySelf: "start",
              minHeight: "34px",
              minWidth: "112px",
              opacity: loading ? 0.7 : 1,
              padding: "0 14px",
              whiteSpace: "nowrap",
              width: "fit-content"
            }}
            type="submit"
          >{loading ? "正在验证..." : "验证并进入"}</button>
        </form>
      </section>
    </main>
  );
}
