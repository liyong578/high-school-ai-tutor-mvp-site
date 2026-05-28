"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { mockReport } from "@/lib/mockReport";
import type { ChoiceAnswer, PracticeQuestion, StudyReport } from "@/lib/types";

type PracticeState = {
  studentAnswer: string;
  studentReasoning: string;
  feedback: string;
  hintLevel: 0 | 1 | 2;
  showSolution: boolean;
  loading: boolean;
};

const defaultPracticeState: PracticeState = {
  studentAnswer: "",
  studentReasoning: "",
  feedback: "",
  hintLevel: 0,
  showSolution: false,
  loading: false
};

export default function ReportClient() {
  const [report, setReport] = useState<StudyReport | null>(null);
  const [originalQuestion, setOriginalQuestion] = useState("");
  const [practiceStates, setPracticeStates] = useState<Record<string, PracticeState>>({});

  useEffect(() => {
    const stored = sessionStorage.getItem("latestStudyReport");
    const storedQuestion = sessionStorage.getItem("latestQuestionText") || "";
    setReport(stored ? JSON.parse(stored) : mockReport("physics", "不确定"));
    setOriginalQuestion(storedQuestion);
  }, []);

  if (!report) {
    return <div className="container">正在加载错题诊断报告...</div>;
  }

  function updatePracticeState(id: string, patch: Partial<PracticeState>) {
    setPracticeStates((current) => ({
      ...current,
      [id]: { ...(current[id] || defaultPracticeState), ...patch }
    }));
  }

  async function handlePracticeSubmit(item: PracticeQuestion) {
    const state = practiceStates[item.id] || defaultPracticeState;

    if (!state.studentAnswer.trim()) {
      updatePracticeState(item.id, { feedback: "请先写下你的答案或选项。" });
      return;
    }

    updatePracticeState(item.id, { loading: true, feedback: "正在判断你的答案和思路..." });

    try {
      const response = await fetch("/api/practice/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalQuestion,
          practiceQuestion: item.question,
          expectedAnswer: item.expectedAnswer,
          studentAnswer: state.studentAnswer,
          studentReasoning: state.studentReasoning,
          subject: report.topicCard.subject,
          mistakeTags: report.errorDiagnosis.tags
        })
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "答案判断失败，请稍后重试。");
      }

      updatePracticeState(item.id, {
        loading: false,
        feedback: [
          data.isCorrect ? "答案判断：基本正确。" : "答案判断：还不稳。",
          data.isReasoningCorrect ? "思路判断：思路基本正确。" : "思路判断：还需要修正。",
          data.feedback,
          data.nextHint ? `下一步提示：${data.nextHint}` : "",
          data.stillHasMistakeTag?.length ? `仍需注意：${data.stillHasMistakeTag.join("、")}` : "",
          data.shouldReviewConcept ? "建议回看概念讲解卡后再试一次。" : ""
        ]
          .filter(Boolean)
          .join("\n")
      });
    } catch (error) {
      updatePracticeState(item.id, {
        loading: false,
        feedback: error instanceof Error ? error.message : "答案判断失败，请稍后重试。"
      });
    }
  }

  return (
    <div className="container">
      <div className="report-header">
        <div>
          <p className="eyebrow">错题诊断报告</p>
          <h1>这道错题的关键，不只是答案。</h1>
          <p className="lead">下面按考点、选项、错因、概念、解题路径、同类题陪练和家长报告拆开看。</p>
        </div>
        <Link className="button secondary" href="/analysis">再诊断一题</Link>
      </div>

      <section className="report-grid">
        <article className="card report-card">
          <h2>本题考什么</h2>
          <div className="kv-grid">
            <div className="kv"><span>科目</span><strong>{report.topicCard.subject}</strong></div>
            <div className="kv"><span>章节</span><strong>{report.topicCard.chapter}</strong></div>
            <div className="kv"><span>知识点</span><strong>{report.topicCard.knowledgePoints.join("、")}</strong></div>
            <div className="kv"><span>难度</span><strong>{report.topicCard.difficulty}</strong></div>
          </div>
        </article>

        {isChoiceAnswerVisible(report.choiceAnswer) ? <ChoiceAnswerCard choiceAnswer={report.choiceAnswer} /> : null}

        <article className="card report-card">
          <h2>你为什么会错</h2>
          <div className="tag-list">
            {report.errorDiagnosis.tags.map((tag) => (
              <span className="tag" key={tag}>{tag}</span>
            ))}
          </div>
          <p><strong>为什么错：</strong>{report.errorDiagnosis.reason}</p>
          <p><strong>正确理解：</strong>{report.errorDiagnosis.correctUnderstanding}</p>
          <p className="mistake">下次怎么避免：{report.errorDiagnosis.fixMethod}</p>
        </article>

        <article className="card report-card">
          <h2>这个概念怎么理解</h2>
          <p><strong>一句话：</strong>{report.conceptCard.oneSentence}</p>
          <p><strong>生活类比：</strong>{report.conceptCard.lifeAnalogy}</p>
          <div className="formula">{report.conceptCard.formulaMeaning}</div>
          <div className="mistake">常见误区：{report.conceptCard.commonMistakes.join("；")}</div>
          <p><strong>考试怎么考：</strong>{report.conceptCard.examFocus}</p>
        </article>

        <article className="card report-card">
          <h2>正确解题路径</h2>
          <ol className="step-list">
            {report.solutionSteps.map((step) => (
              <li key={step.name}>
                <span className="step-name">{step.name}</span>
                <span>{step.content}</span>
              </li>
            ))}
          </ol>
        </article>

        <article className="card report-card">
          <h2>同类题陪练</h2>
          <div className="practice-list">
            {report.practiceQuestions.map((item) => (
              <PracticeQuestionCard
                item={item}
                key={item.id}
                onSubmit={() => handlePracticeSubmit(item)}
                state={practiceStates[item.id] || defaultPracticeState}
                updateState={(patch) => updatePracticeState(item.id, patch)}
              />
            ))}
          </div>
        </article>

        <article className="card report-card">
          <h2>本轮训练总结</h2>
          <div className="kv-grid">
            <div className="kv"><span>已完成</span><strong>{report.practiceSummary?.completedCount ?? 0} 题</strong></div>
            <div className="kv"><span>答对</span><strong>{report.practiceSummary?.correctCount ?? 0} 题</strong></div>
          </div>
          <p><strong>仍需关注：</strong>{report.practiceSummary?.remainingMistakeTags?.join("、") || report.errorDiagnosis.tags.join("、")}</p>
          <p className="hint-box">{report.practiceSummary?.nextRecommendation || "完成三道同类题后，再回看仍然出错的概念卡。"}</p>
        </article>

        <article className="card report-card">
          <h2>家长一句话报告</h2>
          <p className="formula">{report.reviewAdvice.parentSummary || `本题暴露出孩子对【${report.reviewAdvice.weakPoint}】掌握不稳，建议下一步按同类题继续巩固。`}</p>
          <p><strong>本次薄弱点：</strong>{report.reviewAdvice.weakPoint}</p>
          <p><strong>下一步建议：</strong>{report.reviewAdvice.nextStep}</p>
          <p><strong>训练方向：</strong>{report.reviewAdvice.trainingDirection}</p>
        </article>
      </section>
    </div>
  );
}

function ChoiceAnswerCard({ choiceAnswer }: { choiceAnswer: ChoiceAnswer }) {
  return (
    <article className="card report-card">
      <h2>选择题答案</h2>
      <div className="kv-grid">
        <div className="kv"><span>正确选项</span><strong>{choiceAnswer.correctOption}</strong></div>
        <div className="kv"><span>正确答案内容</span><strong>{choiceAnswer.correctContent || "不确定"}</strong></div>
      </div>
      <p><strong>为什么选它：</strong>{choiceAnswer.reason}</p>
      <div className="practice-list">
        {(["A", "B", "C", "D"] as const).map((option) => (
          <p className="practice-body" key={option}><strong>{option}：</strong>{choiceAnswer.optionAnalysis?.[option] || "未识别到该选项。"}</p>
        ))}
      </div>
      <p className="mistake">易错提醒：{choiceAnswer.commonTrap}</p>
    </article>
  );
}

function PracticeQuestionCard({
  item,
  state,
  updateState,
  onSubmit
}: {
  item: PracticeQuestion;
  state: PracticeState;
  updateState: (patch: Partial<PracticeState>) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="card report-card" style={{ boxShadow: "none" }}>
      <div className="tag-list">
        <span className="tag">{item.title}</span>
        <span className="tag">{item.relatedMistakeTag}</span>
      </div>
      <p><strong>训练目的：</strong>{item.purpose}</p>
      <p className="practice-body"><strong>题目：</strong>{item.question}</p>

      <div className="field">
        <label>你的答案/选项</label>
        <input className="input" value={state.studentAnswer} onChange={(event) => updateState({ studentAnswer: event.target.value })} />
      </div>
      <div className="field">
        <label>你的思路，可选</label>
        <textarea className="textarea" value={state.studentReasoning} onChange={(event) => updateState({ studentReasoning: event.target.value })} />
      </div>

      <div className="tag-list">
        <button className="button" disabled={state.loading} onClick={onSubmit} type="button">{state.loading ? "正在判断..." : "提交答案"}</button>
        <button className="button secondary" onClick={() => updateState({ hintLevel: Math.max(state.hintLevel, 1) as 1 | 2 })} type="button">给我一点提示</button>
        <button className="button secondary" onClick={() => updateState({ hintLevel: 2 })} type="button">再提示一点</button>
        <button className="button secondary" onClick={() => updateState({ showSolution: true })} type="button">查看完整解析</button>
      </div>

      {state.hintLevel >= 1 ? <p className="hint-box">提示 1：{item.hintLevel1}</p> : null}
      {state.hintLevel >= 2 ? <p className="hint-box">提示 2：{item.hintLevel2}</p> : null}
      {state.feedback ? <p className="mistake" style={{ whiteSpace: "pre-line" }}>{state.feedback}</p> : null}
      {state.showSolution ? (
        <div className="formula">
          <p><strong>参考答案：</strong>{item.expectedAnswer}</p>
          <p><strong>完整解析：</strong>{item.solution}</p>
          <p><strong>易错点：</strong>{item.commonTrap}</p>
        </div>
      ) : null}
    </div>
  );
}

function isChoiceAnswerVisible(choiceAnswer: StudyReport["choiceAnswer"]): choiceAnswer is ChoiceAnswer {
  return Boolean(choiceAnswer && (choiceAnswer.correctOption || choiceAnswer.reason));
}
