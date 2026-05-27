"use client";

import { useMemo, useState } from "react";
import type { StudyReport } from "@/lib/types";

type ProviderOption = {
  id: string;
  label: string;
};

type ModelResult = {
  id: string;
  name: string;
  provider: string;
  success: boolean;
  fallbackToMock: boolean;
  report?: StudyReport;
  message?: string;
};

const providerOptions: ProviderOption[] = [
  { id: "default", label: "当前默认模型" },
  { id: "deepseek", label: "DeepSeek" },
  { id: "kimi", label: "Kimi" },
  { id: "openai", label: "OpenAI" },
  { id: "bestopenapi", label: "BestOpenAPI" },
  { id: "mock", label: "Mock" }
];

const ratings = ["好，可以用", "一般，需要改", "有明显错误"];

export default function ModelTestClient() {
  const [password, setPassword] = useState("");
  const [subject, setSubject] = useState<"physics" | "chemistry">("physics");
  const [question, setQuestion] = useState("");
  const [studentAnswer, setStudentAnswer] = useState("");
  const [stuckPoint, setStuckPoint] = useState("");
  const [selectedProviders, setSelectedProviders] = useState<string[]>(["default", "mock"]);
  const [results, setResults] = useState<ModelResult[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const exportJson = useMemo(
    () =>
      JSON.stringify(
        {
          subject,
          question,
          studentAnswer,
          stuckPoint,
          results: results.map((item) => ({
            ...item,
            manualMark: marks[item.id] || "",
            note: notes[item.id] || ""
          }))
        },
        null,
        2
      ),
    [subject, question, studentAnswer, stuckPoint, results, marks, notes]
  );

  function toggleProvider(provider: string) {
    setSelectedProviders((current) =>
      current.includes(provider) ? current.filter((item) => item !== provider) : [...current, provider]
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (!password.trim()) {
      setMessage("请输入访问密码。");
      return;
    }

    if (!question.trim()) {
      setMessage("请先输入测试题目。");
      return;
    }

    if (selectedProviders.length === 0) {
      setMessage("请至少选择一个模型。");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/model-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, subject, question, studentAnswer, stuckPoint, providers: selectedProviders })
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "模型对比失败。");
      }

      setResults(data.results || []);
      setMarks({});
      setNotes({});
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "模型对比失败。");
    } finally {
      setLoading(false);
    }
  }

  async function copyMarkdown() {
    const markdown = results
      .map((item) => {
        const report = item.report;
        return [
          `## ${item.name}`,
          `- 成功：${item.success ? "是" : "否"}`,
          `- fallback 到 Mock：${item.fallbackToMock ? "是" : "否"}`,
          `- 人工标记：${marks[item.id] || "未标记"}`,
          `- 备注：${notes[item.id] || ""}`,
          report ? `- 本题考点：${report.topicCard.knowledgePoints.join("、")}` : `- 错误：${item.message || "该模型未配置或调用失败。"}`,
          report?.choiceAnswer ? `- 选择题答案：${report.choiceAnswer.correctOption}，${report.choiceAnswer.reason}` : "",
          report ? `- 错因判断：${report.errorDiagnosis.tags.join("、")}；${report.errorDiagnosis.reason}` : "",
          report ? `- 家长一句话：${report.reviewAdvice.parentSummary || ""}` : ""
        ]
          .filter(Boolean)
          .join("\n");
      })
      .join("\n\n");

    await navigator.clipboard.writeText(markdown || exportJson);
    setMessage("已复制评测结果。");
  }

  return (
    <section className="form-wrap">
      <form className="card panel" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="password">访问密码</label>
          <input className="input" id="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </div>

        <div className="field">
          <label htmlFor="subject">科目选择</label>
          <select className="select" id="subject" value={subject} onChange={(event) => setSubject(event.target.value as "physics" | "chemistry")}>
            <option value="physics">物理</option>
            <option value="chemistry">化学</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="question">题目输入框</label>
          <textarea className="textarea" id="question" value={question} onChange={(event) => setQuestion(event.target.value)} />
        </div>

        <div className="field">
          <label htmlFor="studentAnswer">学生错误答案 / 卡住点输入框，可选</label>
          <textarea className="textarea" id="studentAnswer" value={studentAnswer} onChange={(event) => setStudentAnswer(event.target.value)} />
        </div>

        <div className="field">
          <label htmlFor="stuckPoint">补充卡住点，可选</label>
          <textarea className="textarea" id="stuckPoint" value={stuckPoint} onChange={(event) => setStuckPoint(event.target.value)} />
        </div>

        <div className="field">
          <label>模型选择</label>
          <div className="tag-list">
            {providerOptions.map((option) => (
              <label className="tag" key={option.id} style={{ cursor: "pointer" }}>
                <input checked={selectedProviders.includes(option.id)} onChange={() => toggleProvider(option.id)} type="checkbox" /> {option.label}
              </label>
            ))}
          </div>
        </div>

        {message ? <p className="mistake">{message}</p> : null}
        <button className="button" disabled={loading} type="submit">
          {loading ? "正在对比..." : "开始对比"}
        </button>
      </form>

      <div className="report-grid">
        {results.map((item) => (
          <article className="card report-card" key={item.id}>
            <h2>{item.name}</h2>
            <div className="kv-grid">
              <div className="kv"><span>是否成功</span><strong>{item.success ? "成功" : "失败"}</strong></div>
              <div className="kv"><span>Fallback 到 Mock</span><strong>{item.fallbackToMock ? "是" : "否"}</strong></div>
            </div>

            {item.report ? <ModelReport report={item.report} /> : <p className="mistake">{item.message || "该模型未配置或调用失败。"}</p>}

            <div className="field" style={{ marginTop: 16 }}>
              <label>人工标记</label>
              <div className="tag-list">
                {ratings.map((rating) => (
                  <button
                    className={marks[item.id] === rating ? "button" : "button secondary"}
                    key={rating}
                    onClick={() => setMarks((current) => ({ ...current, [item.id]: rating }))}
                    type="button"
                  >
                    {rating}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label>备注</label>
              <textarea
                className="textarea"
                onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                placeholder="记录这个模型哪里讲得好或哪里有问题。"
                value={notes[item.id] || ""}
              />
            </div>
          </article>
        ))}

        {results.length > 0 ? (
          <article className="card report-card">
            <h2>导出结果</h2>
            <button className="button secondary" onClick={copyMarkdown} type="button">复制为 Markdown</button>
            <details style={{ marginTop: 12 }}>
              <summary>查看 JSON</summary>
              <pre style={{ whiteSpace: "pre-wrap" }}>{exportJson}</pre>
            </details>
          </article>
        ) : null}
      </div>
    </section>
  );
}

function ModelReport({ report }: { report: StudyReport }) {
  return (
    <div className="flow-list">
      <p><strong>本题考点：</strong>{report.topicCard.knowledgePoints.join("、")}</p>
      {report.choiceAnswer ? <p><strong>选择题答案：</strong>{report.choiceAnswer.correctOption}。{report.choiceAnswer.reason}</p> : null}
      <p><strong>错因判断：</strong>{report.errorDiagnosis.tags.join("、")}。{report.errorDiagnosis.reason}</p>
      <p><strong>核心概念解释：</strong>{report.conceptCard.oneSentence}</p>
      <div>
        <strong>解题步骤：</strong>
        <ol className="step-list" style={{ marginTop: 8 }}>
          {report.solutionSteps.map((step) => (
            <li key={step.name}><span className="step-name">{step.name}</span><span>{step.content}</span></li>
          ))}
        </ol>
      </div>
      <div>
        <strong>同类题训练：</strong>
        <div className="practice-list" style={{ marginTop: 8 }}>
          {report.practiceQuestions.map((item, index) => (
            <details key={`${item.question}-${index}`}>
              <summary>{item.type || `同类题 ${index + 1}`}</summary>
              <p className="practice-body">{item.question}</p>
              <p className="mistake">易错点：{item.commonTrap}</p>
            </details>
          ))}
        </div>
      </div>
      <p className="formula">{report.reviewAdvice.parentSummary || "暂无家长一句话报告。"}</p>
    </div>
  );
}
