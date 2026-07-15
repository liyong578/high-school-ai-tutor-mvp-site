"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import AppShell from "@/components/AppShell";
import FormulaRenderer from "@/components/FormulaRenderer";
import { repairCachedChoiceReport } from "@/components/ReportChoiceConsistencyGuard";
import ToolboxCard from "@/components/ToolboxCard";
import { mockReport } from "@/lib/mockReport";
import type { ChoiceAnswer, Grade, PracticeQuestion, StudyReport } from "@/lib/types";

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
  const [practiceQuestions, setPracticeQuestions] = useState<PracticeQuestion[]>([]);
  const [practiceStates, setPracticeStates] = useState<Record<string, PracticeState>>({});
  const [practiceLoading, setPracticeLoading] = useState(false);
  const [practiceError, setPracticeError] = useState("");
  const [exportLoading, setExportLoading] = useState(false);
  const [exportStatus, setExportStatus] = useState("");
  const exportReportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stored = sessionStorage.getItem("latestStudyReport");
    const storedQuestion = sessionStorage.getItem("latestQuestionText") || "";
    const storedDiagramDescription = sessionStorage.getItem("latestDiagramDescription") || "";
    const storedDiagramUnderstanding = sessionStorage.getItem("latestDiagramUnderstanding") || storedDiagramDescription;
    const storedImagePreview = sessionStorage.getItem("latestQuestionImageDataUrl") || "";
    const storedDiagramPreview = sessionStorage.getItem("latestDiagramImageDataUrl") || "";
    const storedIsDiagramQuestion = sessionStorage.getItem("latestIsDiagramQuestion") === "true";
    const parsedReport = stored ? JSON.parse(stored) as StudyReport : mockReport("physics", "不确定");
    const choiceRepaired = repairCachedChoiceReport(parsedReport, storedQuestion);
    if (choiceRepaired) {
      sessionStorage.setItem("latestStudyReport", JSON.stringify(parsedReport));
    }
    const isDiagramQuestion = Boolean(parsedReport.isDiagramQuestion || storedIsDiagramQuestion);
    const initialReport = {
      ...parsedReport,
      grade: normalizeGrade(parsedReport.grade),
      isDiagramQuestion,
      diagramDescription: parsedReport.diagramDescription || storedDiagramDescription,
      diagramUnderstanding: parsedReport.diagramUnderstanding || storedDiagramUnderstanding,
      questionImagePreview: parsedReport.questionImagePreview || (isDiagramQuestion ? storedImagePreview : ""),
      diagramImagePreview: parsedReport.diagramImagePreview || (isDiagramQuestion ? storedDiagramPreview : "")
    };
    setReport(initialReport);
    setOriginalQuestion(storedQuestion);

    const cacheKey = buildPracticeCacheKey(storedQuestion, initialReport);
    const cached = sessionStorage.getItem(cacheKey);
    if (cached) {
      try {
        setPracticeQuestions(JSON.parse(cached) as PracticeQuestion[]);
        return;
      } catch {
        sessionStorage.removeItem(cacheKey);
      }
    }

    if (initialReport.practiceQuestions?.length) {
      setPracticeQuestions(initialReport.practiceQuestions);
      sessionStorage.setItem(cacheKey, JSON.stringify(initialReport.practiceQuestions));
    }
  }, []);

  const currentReport = report;
  const reportGrade = normalizeGrade(currentReport?.grade);
  const diagramUnderstanding = currentReport?.diagramUnderstanding?.trim() || currentReport?.diagramDescription?.trim() || "";
  const shouldShowDiagramModules = Boolean(currentReport?.isDiagramQuestion);
  const questionImagePreview = currentReport?.questionImagePreview || "";
  const diagramImagePreview = currentReport?.diagramImagePreview || "";
  const practiceCacheKey = useMemo(() => (currentReport ? buildPracticeCacheKey(originalQuestion, currentReport) : ""), [originalQuestion, currentReport]);

  if (!currentReport) {
    return <div className="container">正在加载错题诊断报告...</div>;
  }

  function updatePracticeState(id: string, patch: Partial<PracticeState>) {
    setPracticeStates((current) => ({
      ...current,
      [id]: { ...(current[id] || defaultPracticeState), ...patch }
    }));
  }

  function handlePrintReport() {
    window.print();
  }

  async function handleExportReportImage() {
    if (!exportReportRef.current || exportLoading) return;

    setExportLoading(true);
    setExportStatus("正在生成报告长图...");

    try {
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(exportReportRef.current, {
        backgroundColor: "#ffffff",
        cacheBust: true,
        pixelRatio: 2,
        style: {
          left: "0",
          position: "static",
          top: "0"
        }
      });
      const link = document.createElement("a");
      link.download = `练会物化-错因诊断报告-${Date.now()}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setExportStatus("报告长图已生成，老师可保存后发给家长。");
    } catch {
      setExportStatus("长图生成失败，请稍后再试。");
    } finally {
      setExportLoading(false);
    }
  }

  async function handleGeneratePractice() {
    if (!currentReport || practiceLoading) return;

    if (practiceQuestions.length > 0) {
      setPracticeError("");
      return;
    }

    const cached = sessionStorage.getItem(practiceCacheKey);
    if (cached) {
      try {
        setPracticeQuestions(JSON.parse(cached) as PracticeQuestion[]);
        setPracticeError("");
        return;
      } catch {
        sessionStorage.removeItem(practiceCacheKey);
      }
    }

    setPracticeLoading(true);
    setPracticeError("");

    try {
      const response = await fetch("/api/practice/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalQuestion,
          diagramDescription: currentReport.diagramUnderstanding || currentReport.diagramDescription || "",
          grade: reportGrade,
          subject: currentReport.topicCard.subject === "化学" ? "chemistry" : "physics",
          chapter: currentReport.topicCard.chapter,
          knowledgePoint: currentReport.topicCard.knowledgePoints.join("、"),
          difficulty: currentReport.topicCard.difficulty,
          mistakeTags: currentReport.errorDiagnosis.tags,
          mistakeReason: currentReport.errorDiagnosis.reason,
          correctAnswer: currentReport.choiceAnswer?.correctContent || currentReport.choiceAnswer?.correctOption || "",
          reportSummary: currentReport.reviewAdvice.parentSummary || currentReport.reviewAdvice.nextStep
        })
      });
      const data = await response.json();

      if (!response.ok || !data.success || !Array.isArray(data.practiceQuestions)) {
        throw new Error(data.message || "针对练习生成失败，请稍后再试。");
      }

      setPracticeQuestions(data.practiceQuestions);
      sessionStorage.setItem(practiceCacheKey, JSON.stringify(data.practiceQuestions));
    } catch (error) {
      setPracticeError(error instanceof Error ? error.message : "针对练习生成失败，请稍后再试。");
    } finally {
      setPracticeLoading(false);
    }
  }

  async function handlePracticeSubmit(item: PracticeQuestion) {
    const activeReport = currentReport;
    if (!activeReport) return;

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
          expectedAnswer: item.expectedAnswer || item.answer || "",
          studentAnswer: state.studentAnswer,
          studentReasoning: state.studentReasoning,
          subject: activeReport.topicCard.subject,
          mistakeTags: activeReport.errorDiagnosis.tags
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
        ].filter(Boolean).join("\n")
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
      <style>{reportExportStyles}</style>
      <div className="lh-report-screen">
        <div className="lh-report-page">
          <main className="lh-report-main-column">
            <section className="lh-report-title-card">
              <p className="lh-kicker">错题诊断报告</p>
              <h2>这道错题的关键，不只是答案。</h2>
              <p>下面按考点、错因、概念、解题路径展开看。看完后，可以再生成三道针对练习。</p>
            </section>

            {isChoiceAnswerVisible(currentReport.choiceAnswer)
              ? <ChoiceAnswerCard choiceAnswer={currentReport.choiceAnswer} />
              : <ReferenceAnswerCard report={currentReport} />}

            {shouldShowDiagramModules ? (
              <DiagramReportSections
                diagramImagePreview={diagramImagePreview}
                diagramUnderstanding={diagramUnderstanding}
                questionImagePreview={questionImagePreview}
              />
            ) : null}

            <section className="lh-card lh-report-main-card">
              <div className="lh-section-head compact">
                <h2>本题考什么</h2>
                <p>先把题目归到正确的知识位置。</p>
              </div>
              <div className="lh-stat-grid compact">
                <InfoTile label="年级" value={reportGrade} icon="级" />
                <InfoTile label="科目" value={currentReport.topicCard.subject} icon="科" />
                <InfoTile label="章节" value={currentReport.topicCard.chapter} icon="章" />
                <InfoTile label="知识点" value={currentReport.topicCard.knowledgePoints.join("、")} icon="点" />
                <InfoTile label="难度" value={currentReport.topicCard.difficulty} icon="阶" />
              </div>
            </section>

            <section className="lh-card lh-mistake-card">
              <div className="lh-section-head compact">
                <h2>你为什么会错</h2>
                <p>先定位错因，再决定怎么补。</p>
              </div>
              <div className="lh-tags">
                {currentReport.errorDiagnosis.tags.map((tag) => <span key={tag}>{tag}</span>)}
              </div>
              <div className="lh-compact-text">
                <p><FormulaRenderer text={currentReport.errorDiagnosis.reason} /></p>
                <p><strong>正确理解：</strong><FormulaRenderer inline text={currentReport.errorDiagnosis.correctUnderstanding} /></p>
                <p><strong>下次怎么避免：</strong><FormulaRenderer inline text={currentReport.errorDiagnosis.fixMethod} /></p>
              </div>
            </section>

            <section className="lh-card lh-concept-card">
              <div className="lh-section-head compact">
                <h2>正确理解 / 概念讲解</h2>
                <p><FormulaRenderer text={currentReport.conceptCard.oneSentence} /></p>
              </div>
              <div className="lh-concept-grid">
                <div><strong>生活类比</strong><p><FormulaRenderer text={currentReport.conceptCard.lifeAnalogy} /></p></div>
                <div><strong>公式含义</strong><p><FormulaRenderer text={currentReport.conceptCard.formulaMeaning} /></p></div>
                <div><strong>考试怎么考</strong><p><FormulaRenderer text={currentReport.conceptCard.examFocus} /></p></div>
              </div>
              <div className="lh-tags warning">
                {currentReport.conceptCard.commonMistakes.map((item) => <span key={item}><FormulaRenderer inline text={item} /></span>)}
              </div>
            </section>

            <section className="lh-card lh-steps-card">
              <div className="lh-section-head compact">
                <h2>解题路径</h2>
                <p>把题目拆成可执行的短步骤。</p>
              </div>
              <ol className="lh-step-list compact">
                {currentReport.solutionSteps.map((step, index) => (
                  <li key={step.name}>
                    <span>{index + 1}</span>
                    <div><strong>{step.name}</strong><p><FormulaRenderer text={step.content} /></p></div>
                  </li>
                ))}
              </ol>
            </section>

            <section className="lh-card lh-practice-card">
              <div className="lh-section-head compact">
                <h2>同类题训练 / 三道陪练题</h2>
                <p>先尝试，再看提示，最后看完整解析。</p>
              </div>

              {practiceQuestions.length === 0 ? (
                <div className="lh-practice-empty-state">
                  <div className="lh-compact-text">
                    <p>这道题暴露出你的薄弱点。点击下面按钮，系统会生成 3 道同类训练题，帮你检查自己是否真正掌握。</p>
                  </div>
                  <div className="lh-practice-action-row" data-export-exclude="true">
                    <button className="lh-primary-button" disabled={practiceLoading} onClick={handleGeneratePractice} type="button">
                      {practiceLoading ? "正在生成针对练习..." : "开始针对练习"}
                    </button>
                    <button className="lh-outline-button" onClick={handlePrintReport} type="button">打印报告</button>
                    <button className="lh-outline-button" disabled={exportLoading} onClick={handleExportReportImage} type="button">
                      {exportLoading ? "正在导出..." : "导出报告"}
                    </button>
                  </div>
                  {exportStatus ? <p className="lh-export-status">{exportStatus}</p> : null}
                  {practiceError ? <p className="lh-warning-note">{practiceError}</p> : null}
                </div>
              ) : (
                <>
                  <div className="lh-practice-cards">
                    {practiceQuestions.map((item, index) => {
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
                  {practiceError ? <p className="lh-warning-note">{practiceError}</p> : null}
                </>
              )}
            </section>
          </main>

          <aside className="lh-report-summary-column">
            <ParentSummaryCard report={currentReport} />
          </aside>
        </div>

        <div className="lh-report-toolbox-wrap">
          <ToolboxCard />
        </div>
      </div>

      <FormalExportReport refNode={exportReportRef} report={currentReport} reportGrade={reportGrade} />
    </AppShell>
  );
}

function DiagramReportSections({ questionImagePreview, diagramImagePreview, diagramUnderstanding }: { questionImagePreview: string; diagramImagePreview: string; diagramUnderstanding: string }) {
  return (
    <>
      {questionImagePreview ? (
        <section className="lh-card lh-diagram-card">
          <div className="lh-section-head compact">
            <h2>原题图片</h2>
            <p>保留学生提交的原始错题图，方便对照理解。</p>
          </div>
          <div className="lh-diagram-preview">
            <img alt="原题图片" src={questionImagePreview} />
          </div>
        </section>
      ) : null}
      {diagramImagePreview && diagramImagePreview !== questionImagePreview ? (
        <section className="lh-card lh-diagram-card">
          <div className="lh-section-head compact">
            <h2>题目图形区域</h2>
            <p>单独保留题目中的图形部分，便于看图分析。</p>
          </div>
          <div className="lh-diagram-preview">
            <img alt="题目图形区域" src={diagramImagePreview} />
          </div>
        </section>
      ) : null}
      {hasUsefulDiagramDescription(diagramUnderstanding) ? (
        <section className="lh-card lh-diagram-card">
          <div className="lh-section-head compact">
            <h2>图形信息理解</h2>
            <p>先把图中的关键关系说清楚，再进入错因诊断。</p>
          </div>
          <div className="lh-compact-text">
            <FormulaRenderer text={diagramUnderstanding} />
          </div>
        </section>
      ) : null}
    </>
  );
}

function FormalExportReport({ refNode, report, reportGrade }: { refNode: RefObject<HTMLDivElement>; report: StudyReport; reportGrade: Grade }) {
  const diagramUnderstanding = report.diagramUnderstanding || report.diagramDescription || "";

  return (
    <div className="lh-print-export-node" ref={refNode}>
      <div className="lh-export-brand-row">
        <div>
          <p className="lh-export-brand">练会物化 · AI错因陪练智能体</p>
          <h1>AI错因诊断报告</h1>
        </div>
        <span>家长沟通版</span>
      </div>

      <section className="lh-export-section">
        <h2>学生信息</h2>
        <div className="lh-export-info-grid">
          <ExportInfo label="年级" value={reportGrade} />
          <ExportInfo label="科目" value={report.topicCard.subject} />
          <ExportInfo label="难度" value={report.topicCard.difficulty} />
        </div>
      </section>

      {report.isDiagramQuestion && report.questionImagePreview ? (
        <section className="lh-export-section">
          <h2>原题图片</h2>
          <div className="lh-export-image-wrap"><img alt="原题图片" src={report.questionImagePreview} /></div>
        </section>
      ) : null}

      {report.isDiagramQuestion && report.diagramImagePreview && report.diagramImagePreview !== report.questionImagePreview ? (
        <section className="lh-export-section">
          <h2>题目图形区域</h2>
          <div className="lh-export-image-wrap"><img alt="题目图形区域" src={report.diagramImagePreview} /></div>
        </section>
      ) : null}

      {report.isDiagramQuestion && hasUsefulDiagramDescription(diagramUnderstanding) ? (
        <section className="lh-export-section">
          <h2>图形信息理解</h2>
          <p><FormulaRenderer text={diagramUnderstanding} /></p>
        </section>
      ) : null}

      <section className="lh-export-section">
        <h2>知识点</h2>
        <p><FormulaRenderer text={`${report.topicCard.chapter}｜${report.topicCard.knowledgePoints.join("、")}`} /></p>
      </section>

      <section className="lh-export-section">
        <h2>错因类型</h2>
        <div className="lh-tags compact">{report.errorDiagnosis.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
      </section>

      <section className="lh-export-section">
        <h2>为什么会错</h2>
        <p><FormulaRenderer text={report.errorDiagnosis.reason} /></p>
        <p><strong>正确理解：</strong><FormulaRenderer inline text={report.errorDiagnosis.correctUnderstanding} /></p>
        <p><strong>下次避免：</strong><FormulaRenderer inline text={report.errorDiagnosis.fixMethod} /></p>
      </section>

      <section className="lh-export-section lh-export-parent-summary">
        <h2>家长摘要</h2>
        <p><FormulaRenderer text={getParentSummary(report)} /></p>
      </section>

      <section className="lh-export-section">
        <h2>推荐训练方向</h2>
        <p><FormulaRenderer text={report.reviewAdvice.trainingDirection || report.reviewAdvice.nextStep} /></p>
      </section>

      <section className="lh-export-contact">
        <strong>机构联系方式</strong>
        <p>老师可在发送前补充校区、电话或微信。</p>
      </section>
    </div>
  );
}

function ExportInfo({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <small>{label}</small>
      <strong><FormulaRenderer inline text={value} /></strong>
    </div>
  );
}

function InfoTile({ label, value, icon }: { label: string; value: string; icon: string }) {
  return (
    <div className="lh-stat-card">
      <span>{icon}</span>
      <small>{label}</small>
      <strong><FormulaRenderer inline text={value} /></strong>
    </div>
  );
}

function ChoiceAnswerCard({ choiceAnswer }: { choiceAnswer: ChoiceAnswer }) {
  return (
    <section className="lh-card lh-choice-card">
      <div className="lh-section-head compact">
        <h2>选择题答案</h2>
        <p>先看正确选项，再看每个选项为什么对或错。</p>
      </div>
      <div className="lh-choice-answer compact">
        <span>正确选项</span>
        <strong>{choiceAnswer.correctOption}</strong>
        <p><FormulaRenderer inline text={choiceAnswer.correctContent || "不确定"} /></p>
      </div>
      <p className="lh-choice-reason"><strong>为什么选它：</strong><FormulaRenderer inline text={choiceAnswer.reason} /></p>
      <div className="lh-option-grid wide">
        {(["A", "B", "C", "D"] as const).map((option) => {
          const isCorrect = choiceAnswer.correctOption.includes(option);
          return (
            <div className={isCorrect ? "correct" : ""} key={option}>
              <strong>{option}</strong>
              <p><FormulaRenderer text={choiceAnswer.optionAnalysis?.[option] || "未识别到该选项。"} /></p>
            </div>
          );
        })}
      </div>
      <span className="lh-trap-tag">易错提醒：<FormulaRenderer inline text={choiceAnswer.commonTrap} /></span>
    </section>
  );
}

function ReferenceAnswerCard({ report }: { report: StudyReport }) {
  const answer = getReferenceAnswer(report);

  return (
    <section className="lh-card lh-reference-answer-card">
      <div className="lh-section-head compact">
        <h2>参考答案</h2>
        <p>非选择题先看关键结论，再看下面的完整解题路径。</p>
      </div>
      <div className="lh-reference-answer compact">
        <span>关键结论</span>
        <p><FormulaRenderer text={answer.finalAnswer} /></p>
      </div>
      <p className="lh-choice-reason"><strong>判断依据：</strong><FormulaRenderer inline text={answer.reason} /></p>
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
    <article className="lh-practice-item-card compact">
      <div className="lh-practice-topline compact">
        <span className="lh-row-icon">练</span>
        <div>
          <strong>{item.title || "同类训练题"}</strong>
          <p><FormulaRenderer text={item.purpose || "巩固本题核心考点。"} /></p>
        </div>
        <span className="lh-level-pill">{item.difficulty || (item.level === "basic" ? "基础" : item.level === "similar" ? "中等" : "陷阱")}</span>
      </div>
      <p className="lh-question-text"><FormulaRenderer text={item.question} /></p>
      <div className="lh-practice-input-grid">
        <div className="field">
          <label>你的答案/选项</label>
          <input className="input" value={state.studentAnswer} onChange={(event) => updateState({ studentAnswer: event.target.value })} />
        </div>
        <div className="field">
          <label>你的思路，可选</label>
          <textarea className="textarea compact" value={state.studentReasoning} onChange={(event) => updateState({ studentReasoning: event.target.value })} />
        </div>
      </div>
      <div className="lh-card-actions compact">
        <button className="lh-primary-button small" disabled={state.loading} onClick={onSubmit} type="button">{state.loading ? "正在判断..." : "提交答案"}</button>
        <button className="lh-outline-button small" onClick={() => updateState({ hintLevel: Math.max(state.hintLevel, 1) as 1 | 2 })} type="button">给我一点提示</button>
        <button className="lh-outline-button small" onClick={() => updateState({ showSolution: true })} type="button">查看完整解析</button>
      </div>
      {state.hintLevel >= 1 ? <p className="lh-success-note">提示：<FormulaRenderer inline text={item.hintLevel1 || item.hint || "先找题干中的已知条件和核心考点。"} /></p> : null}
      {state.feedback ? <p className="lh-warning-note" style={{ whiteSpace: "pre-line" }}><FormulaRenderer text={state.feedback} /></p> : null}
      {state.showSolution ? (
        <div className="lh-solution-box">
          <p><strong>参考答案：</strong><FormulaRenderer inline text={item.expectedAnswer || item.answer || "暂无参考答案。"} /></p>
          <p><strong>完整解析：</strong><FormulaRenderer inline text={item.solution || item.explanation || "暂无完整解析。"} /></p>
          <p><strong>易错点：</strong><FormulaRenderer inline text={item.commonTrap || "注意不要重复原题中的错因。"} /></p>
        </div>
      ) : null}
    </article>
  );
}

function ParentSummaryCard({ report }: { report: StudyReport }) {
  return (
    <section className="lh-card lh-parent-card sticky">
      <div className="lh-section-head compact">
        <h2>家长摘要</h2>
        <p>家长也能快速看懂的学习反馈。</p>
      </div>
      <p><FormulaRenderer text={getParentSummary(report)} /></p>
      <div className="lh-summary-stack">
        <div>
          <strong>错因标签</strong>
          <div className="lh-tags compact">{report.errorDiagnosis.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
        </div>
        <div>
          <strong>薄弱点</strong>
          <p><FormulaRenderer text={report.reviewAdvice.weakPoint} /></p>
        </div>
        <div>
          <strong>建议继续训练方向</strong>
          <p><FormulaRenderer text={report.reviewAdvice.trainingDirection} /></p>
        </div>
      </div>
      <Link className="lh-primary-button" href="/analysis">再诊断一题</Link>
    </section>
  );
}

function isChoiceAnswerVisible(choiceAnswer: StudyReport["choiceAnswer"]): choiceAnswer is ChoiceAnswer {
  return Boolean(choiceAnswer && (choiceAnswer.correctOption || choiceAnswer.reason));
}

function hasUsefulDiagramDescription(text: string) {
  const normalized = text.trim();
  if (!normalized) return false;
  if (/^(无|没有|无图|无图形|不涉及图形|无需图形信息)[。.!！\s]*$/i.test(normalized)) return false;
  if (/没有图形|无图形|选项没有图形|并非图形题|不是图形题|没有图像|无图像|没有坐标图|没有装置图|没有电路图/.test(normalized)) return false;
  return true;
}

function getReferenceAnswer(report: StudyReport) {
  const conclusionStep = findStepContent(report, ["总结", "套路", "结论"]);
  const reasoningStep = findStepContent(report, ["列式", "推理", "计算", "方法"]);
  const finalAnswer = conclusionStep || reasoningStep || report.errorDiagnosis.correctUnderstanding || report.conceptCard.oneSentence;
  const reason = reasoningStep && reasoningStep !== finalAnswer
    ? reasoningStep
    : report.errorDiagnosis.correctUnderstanding || report.conceptCard.examFocus || report.conceptCard.oneSentence;

  return { finalAnswer, reason };
}

function getParentSummary(report: StudyReport) {
  return report.reviewAdvice.parentSummary || `孩子本次主要卡在【${report.reviewAdvice.weakPoint}】，建议先回看错因和概念，再生成 3 道同类题练习。`;
}

function findStepContent(report: StudyReport, keywords: string[]) {
  return report.solutionSteps.find((step) => keywords.some((keyword) => step.name.includes(keyword)))?.content || "";
}

function buildPracticeCacheKey(question: string, report: StudyReport) {
  const source = [normalizeGrade(report.grade), question, report.diagramUnderstanding || report.diagramDescription || "", report.topicCard.subject, report.topicCard.chapter, report.topicCard.knowledgePoints.join("、"), report.errorDiagnosis.tags.join("、")].join("|");
  return `practiceQuestions:${hashString(source)}`;
}

function normalizeGrade(value: unknown): Grade {
  return value === "高一" || value === "高三" ? value : "高二";
}

function hashString(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash.toString(16);
}

const reportExportStyles = `
.lh-practice-action-row {
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  margin-top: 12px;
  width: 100%;
}
.lh-practice-action-row .lh-primary-button,
.lh-practice-action-row .lh-outline-button {
  border-radius: 7px;
  font-size: 14px;
  min-height: 38px;
  min-width: 0;
  padding: 0 8px;
  white-space: nowrap;
}
.lh-practice-action-row .lh-primary-button {
  flex: 1.35 1 0;
}
.lh-practice-action-row .lh-outline-button {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  box-shadow: none;
  color: #334155;
  flex: 1 1 0;
}
.lh-export-status {
  color: #047857 !important;
  font-size: 14px;
  font-weight: 800;
  margin: 10px 0 0 !important;
}
.lh-diagram-preview,
.lh-export-image-wrap {
  border: 1px solid #dbeafe;
  border-radius: 8px;
  overflow: hidden;
  width: 100%;
}
.lh-diagram-preview img,
.lh-export-image-wrap img {
  display: block;
  max-height: 420px;
  object-fit: contain;
  width: 100%;
}
.lh-print-export-node {
  background: #ffffff;
  color: #0f172a;
  font-family: Arial, "Microsoft YaHei", "PingFang SC", sans-serif;
  left: -10000px;
  line-height: 1.72;
  padding: 36px;
  pointer-events: none;
  position: fixed;
  top: 0;
  width: 794px;
  z-index: -1;
}
.lh-print-export-node h1, .lh-print-export-node h2, .lh-print-export-node p {
  margin-top: 0;
}
.lh-export-brand-row {
  align-items: flex-start;
  border-bottom: 2px solid #dbe7f5;
  display: flex;
  gap: 18px;
  justify-content: space-between;
  margin-bottom: 22px;
  padding-bottom: 18px;
}
.lh-export-brand {
  color: #2563eb;
  font-weight: 900;
  margin-bottom: 8px;
}
.lh-export-brand-row h1 {
  color: #08245c;
  font-size: 30px;
  line-height: 1.2;
  margin-bottom: 0;
}
.lh-export-brand-row > span {
  background: #eaf3ff;
  border-radius: 999px;
  color: #2563eb;
  font-weight: 900;
  padding: 8px 12px;
  white-space: nowrap;
}
.lh-export-section {
  border: 1px solid #dbe7f5;
  border-radius: 8px;
  margin-bottom: 14px;
  padding: 16px;
}
.lh-export-section h2 {
  color: #0f172a;
  font-size: 18px;
  margin-bottom: 10px;
}
.lh-export-section p {
  color: #334155;
  margin-bottom: 8px;
}
.lh-export-info-grid {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.lh-export-info-grid div {
  background: #f8fbff;
  border: 1px solid #e4eefb;
  border-radius: 8px;
  padding: 12px;
}
.lh-export-info-grid small {
  color: #64748b;
  display: block;
  font-weight: 800;
  margin-bottom: 4px;
}
.lh-export-info-grid strong {
  color: #0f172a;
}
.lh-export-parent-summary {
  background: #f8fbff;
}
.lh-export-contact {
  background: #fff7ed;
  border: 1px dashed #fdba74;
  border-radius: 8px;
  color: #9a3412;
  padding: 16px;
}
.lh-export-contact p {
  margin: 4px 0 0;
}
@media (max-width: 380px) {
  .lh-practice-action-row {
    gap: 4px;
  }
  .lh-practice-action-row .lh-primary-button,
  .lh-practice-action-row .lh-outline-button {
    font-size: 13px;
    min-height: 36px;
    padding: 0 5px;
  }
}
@media print {
  @page {
    margin: 14mm;
    size: A4;
  }
  body {
    background: #ffffff !important;
  }
  .lh-sidebar,
  .lh-header,
  .lh-report-screen {
    display: none !important;
  }
  .lh-app-shell {
    background: #ffffff !important;
    display: block !important;
    min-height: auto !important;
  }
  .lh-content {
    padding: 0 !important;
  }
  .lh-print-export-node {
    box-shadow: none !important;
    left: auto !important;
    padding: 0 !important;
    pointer-events: auto !important;
    position: static !important;
    top: auto !important;
    width: auto !important;
    z-index: auto !important;
  }
}
`;
