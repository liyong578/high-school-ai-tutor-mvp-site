"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import ToolboxCard from "@/components/ToolboxCard";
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

  const currentReport = report;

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
          subject: currentReport.topicCard.subject,
          mistakeTags: currentReport.errorDiagnosis.tags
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
    <AppShell title="诊断报告">
      <div className="lh-report-layout">
        <section className="lh-card lh-report-main-card">
          <div className="lh-section-head">
            <h2>错因诊断报告</h2>
            <p>先理解错在哪里，再进入针对练习</p>
          </div>
          <div className="lh-stat-grid">
            <InfoTile label="科目" value={currentReport.topicCard.subject} icon="科" />
            <InfoTile label="章节" value={currentReport.topicCard.chapter} icon="章" />
            <InfoTile label="知识点" value={currentReport.topicCard.knowledgePoints.join("、")} icon="点" />
            <InfoTile label="难度" value={currentReport.topicCard.difficulty} icon="阶" />
          </div>

          <div className="lh-mistake-preview">
            <h3>你为什么会错</h3>
            <div className="lh-tags">
              {currentReport.errorDiagnosis.tags.map((tag) => <span key={tag}>{tag}</span>)}
            </div>
            <p>{currentReport.errorDiagnosis.reason}</p>
            <p><strong>正确理解：</strong>{currentReport.errorDiagnosis.correctUnderstanding}</p>
            <p><strong>下次怎么避免：</strong>{currentReport.errorDiagnosis.fixMethod}</p>
          </div>
        </section>

        {isChoiceAnswerVisible(currentReport.choiceAnswer) ? <ChoiceAnswerCard choiceAnswer={currentReport.choiceAnswer} /> : null}

        <section className="lh-card lh-concept-card">
          <div className="lh-section-head">
            <h2>这个概念怎么理解</h2>
            <p>{currentReport.conceptCard.oneSentence}</p>
          </div>
          <div className="lh-concept-grid">
            <div><strong>生活类比</strong><p>{currentReport.conceptCard.lifeAnalogy}</p></div>
            <div><strong>公式含义</strong><p>{currentReport.conceptCard.formulaMeaning}</p></div>
            <div><strong>考试怎么考</strong><p>{currentReport.conceptCard.examFocus}</p></div>
          </div>
          <div className="lh-tags warning">
            {currentReport.conceptCard.commonMistakes.map((item) => <span key={item}>{item}</span>)}
          </div>
        </section>

        <section className="lh-card lh-steps-card">
          <div className="lh-section-head">
            <h2>正确解题路径</h2>
            <p>把题目拆成可执行的短步骤</p>
          </div>
          <ol className="lh-step-list">
            {currentReport.solutionSteps.map((step, index) => (
              <li key={step.name}>
                <span>{index + 1}</span>
                <div><strong>{step.name}</strong><p>{step.content}</p></div>
              </li>
            ))}
          </ol>
        </section>

        <section className="lh-card lh-practice-card">
          <div className="lh-section-head">
            <h2>针对练习</h2>
            <p>3 道相似题，巩固薄弱点</p>
          </div>
          <div className="lh-practice-cards">
            {currentReport.practiceQuestions.map((item, index) => {
              const itemId = item.id || `practice-${index + 1}`;
              const normalizedItem = { ...item, id: itemId };
              return (
                <PracticeQuestionCard
                  item={normalizedItem}
                  key={itemId}
                  onSubmit={() => handlePracticeSubmit(normalizedItem)}
                  state={practiceStates[itemId] || defaultPracticeState}
                  updateState={(patch) => updatePracticeState(itemId, patch)}
                />
              );
            })}
          </div>
        </section>

        <ParentSummaryCard report={currentReport} />
        <ToolboxCard />
      </div>
    </AppShell>
  );
}

function InfoTile({ label, value, icon }: { label: string; value: string; icon: string }) {
  return (
    <div className="lh-stat-card">
      <span>{icon}</span>
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
  );
}

function ChoiceAnswerCard({ choiceAnswer }: { choiceAnswer: ChoiceAnswer }) {
  return (
    <section className="lh-card lh-choice-card">
      <div className="lh-section-head">
        <h2>选择题答案</h2>
        <p>正确选项和每个选项的简析</p>
      </div>
      <div className="lh-choice-answer">
        <span>正确选项</span>
        <strong>{choiceAnswer.correctOption}</strong>
        <p>{choiceAnswer.correctContent || "不确定"}</p>
      </div>
      <p><strong>为什么选它：</strong>{choiceAnswer.reason}</p>
      <div className="lh-option-grid">
        {(["A", "B", "C", "D"] as const).map((option) => (
          <div key={option}><strong>{option}</strong><p>{choiceAnswer.optionAnalysis?.[option] || "未识别到该选项。"}</p></div>
        ))}
      </div>
      <span className="lh-trap-tag">易错提醒：{choiceAnswer.commonTrap}</span>
    </section>
  );
}

function PracticeQuestionCard({ item, state, updateState, onSubmit }: {
  item: PracticeQuestion;
  state: PracticeState;
  updateState: (patch: Partial<PracticeState>) => void;
  onSubmit: () => void;
}) {
  return (
    <article className="lh-practice-item-card">
      <div className="lh-practice-topline">
        <span className="lh-row-icon">练</span>
        <div>
          <strong>{item.title || "同类训练题"}</strong>
          <p>{item.purpose || "巩固本题核心考点。"}</p>
        </div>
        <span className="lh-level-pill">{item.level === "basic" ? "基础" : item.level === "similar" ? "中等" : "陷阱"}</span>
      </div>
      <p className="lh-question-text">{item.question}</p>
      <div className="field">
        <label>你的答案/选项</label>
        <input className="input" value={state.studentAnswer} onChange={(event) => updateState({ studentAnswer: event.target.value })} />
      </div>
      <div className="field">
        <label>你的思路，可选</label>
        <textarea className="textarea compact" value={state.studentReasoning} onChange={(event) => updateState({ studentReasoning: event.target.value })} />
      </div>
      <div className="lh-card-actions">
        <button className="lh-primary-button small" disabled={state.loading} onClick={onSubmit} type="button">{state.loading ? "正在判断..." : "提交答案"}</button>
        <button className="lh-outline-button small" onClick={() => updateState({ hintLevel: Math.max(state.hintLevel, 1) as 1 | 2 })} type="button">给我一点提示</button>
        <button className="lh-outline-button small" onClick={() => updateState({ hintLevel: 2 })} type="button">再提示一点</button>
        <button className="lh-outline-button small" onClick={() => updateState({ showSolution: true })} type="button">查看完整解析</button>
      </div>
      {state.hintLevel >= 1 ? <p className="lh-success-note">提示 1：{item.hintLevel1 || item.hint || "先找题干中的已知条件和核心考点。"}</p> : null}
      {state.hintLevel >= 2 ? <p className="lh-success-note">提示 2：{item.hintLevel2 || "再对照本题错因，检查是否重复犯错。"}</p> : null}
      {state.feedback ? <p className="lh-warning-note" style={{ whiteSpace: "pre-line" }}>{state.feedback}</p> : null}
      {state.showSolution ? (
        <div className="lh-solution-box">
          <p><strong>参考答案：</strong>{item.expectedAnswer || item.answer || "暂无参考答案。"}</p>
          <p><strong>完整解析：</strong>{item.solution || item.answer || "暂无完整解析。"}</p>
          <p><strong>易错点：</strong>{item.commonTrap || "注意不要重复原错因。"}</p>
        </div>
      ) : null}
    </article>
  );
}

function ParentSummaryCard({ report }: { report: StudyReport }) {
  return (
    <section className="lh-card lh-parent-card">
      <div className="lh-section-head">
        <h2>家长摘要</h2>
        <p>家长也能看懂的学习反馈</p>
      </div>
      <p>{report.reviewAdvice.parentSummary || `孩子本次主要卡在【${report.reviewAdvice.weakPoint}】，建议先完成 3 道同类题训练，再回看本题解析。`}</p>
      <div className="lh-parent-lines">
        <span>本次主要问题：{report.errorDiagnosis.tags.join("、")}</span>
        <span>当前薄弱点：{report.reviewAdvice.weakPoint}</span>
        <span>建议方向：{report.reviewAdvice.trainingDirection}</span>
      </div>
      <Link className="lh-outline-button" href="/analysis">再诊断一题</Link>
    </section>
  );
}

function isChoiceAnswerVisible(choiceAnswer: StudyReport["choiceAnswer"]): choiceAnswer is ChoiceAnswer {
  return Boolean(choiceAnswer && (choiceAnswer.correctOption || choiceAnswer.reason));
}
