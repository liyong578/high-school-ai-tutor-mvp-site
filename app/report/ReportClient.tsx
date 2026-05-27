"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { mockReport } from "@/lib/mockReport";
import type { ChoiceAnswer, StudyReport } from "@/lib/types";

const practiceTypes = ["基础巩固题", "变式训练题", "易错陷阱题"];

export default function ReportClient() {
  const [report, setReport] = useState<StudyReport | null>(null);

  useEffect(() => {
    const stored = sessionStorage.getItem("latestStudyReport");
    setReport(stored ? JSON.parse(stored) : mockReport("physics", "不确定"));
  }, []);

  if (!report) {
    return <div className="container">正在加载错题诊断报告...</div>;
  }

  return (
    <div className="container">
      <div className="report-header">
        <div>
          <p className="eyebrow">错题诊断报告</p>
          <h1>这道错题的关键，不只是答案。</h1>
          <p className="lead">下面按考点、选项、错因、概念、解题路径、同类训练和家长报告拆开看。</p>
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
          <h2>同类题训练</h2>
          <div className="practice-list">
            {report.practiceQuestions.map((item, index) => (
              <details key={`${item.question}-${index}`}>
                <summary>{item.type || practiceTypes[index] || `同类题 ${index + 1}`}</summary>
                <p className="practice-body"><strong>题目：</strong>{item.question}</p>
                <p className="practice-body"><strong>提示：</strong>{item.hint}</p>
                <p className="practice-body"><strong>答案：</strong>{item.answer}</p>
                <p className="mistake">易错点：{item.commonTrap}</p>
              </details>
            ))}
          </div>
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

function isChoiceAnswerVisible(choiceAnswer: StudyReport["choiceAnswer"]): choiceAnswer is ChoiceAnswer {
  return Boolean(choiceAnswer && (choiceAnswer.correctOption || choiceAnswer.reason));
}
