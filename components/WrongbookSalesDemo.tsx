"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import BrandHeader from "@/components/BrandHeader";
import { demoWrongBookRepository } from "@/lib/wrongbook/demoRepository";
import { buildWeeklySummary } from "@/lib/wrongbook/summary";
import type {
  DemoWrongQuestion,
  MasteryStatus,
  QuestionVisual,
  WrongBookFilters
} from "@/lib/wrongbook/types";
import styles from "@/components/wrongbook-sales-demo.module.css";

const statuses: MasteryStatus[] = ["未掌握", "待复习", "已练会"];
const visualLabels: Record<QuestionVisual, string> = {
  force: "力",
  circuit: "电",
  curve: "图",
  apparatus: "器",
  reaction: "反",
  particle: "微"
};

function visualClass(visual: QuestionVisual, compact = false) {
  return [
    styles.questionVisual,
    compact ? styles.visualCompact : "",
    visual !== "force" ? styles[visual] : ""
  ].filter(Boolean).join(" ");
}

function statusClass(status: MasteryStatus) {
  return [
    styles.masteryBadge,
    status === "未掌握" ? styles.unmastered : status === "待复习" ? styles.review : styles.mastered
  ].join(" ");
}

function QuestionDialog({
  question,
  onClose
}: {
  question: DemoWrongQuestion;
  onClose: () => void;
}) {
  return (
    <div className={styles.dialogBackdrop} onClick={onClose} role="presentation">
      <section
        aria-labelledby="diagnosis-title"
        aria-modal="true"
        className={styles.dialog}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <button aria-label="关闭" className={styles.dialogClose} onClick={onClose} type="button">×</button>
        <span className={question.subject === "物理" ? styles.physics : styles.chemistry}>{question.subject}</span>
        <h3 id="diagnosis-title">{question.title}</h3>
        <div className={styles.dialogBlock}>
          <strong>错题内容</strong>
          <p>{question.excerpt}</p>
        </div>
        <div className={styles.dialogBlock}>
          <strong>真正错在这里</strong>
          <p>{question.diagnosis}</p>
        </div>
        <div className={styles.dialogBlock}>
          <strong>重做时这样检查</strong>
          <p>{question.correction}</p>
        </div>
        <div className={styles.dialogFooter}>
          <span className={statusClass(question.masteryStatus)}>{question.masteryStatus}</span>
          <Link href={"/weekly-report/demo?studentId=" + question.studentId}>查看本周学习报告</Link>
        </div>
      </section>
    </div>
  );
}

export function WrongBookDemo() {
  const students = useMemo(() => demoWrongBookRepository.getStudents(), []);
  const [studentId, setStudentId] = useState(students[1].id);
  const [questions, setQuestions] = useState(() => demoWrongBookRepository.getQuestions(students[1].id));
  const [filters, setFilters] = useState<WrongBookFilters>({
    subject: "全部",
    status: "全部",
    knowledgePoint: "全部"
  });
  const [selected, setSelected] = useState<DemoWrongQuestion | null>(null);
  const student = students.find((item) => item.id === studentId) || students[1];
  const summary = buildWeeklySummary(student, questions);
  const knowledgeOptions = Array.from(new Set(questions.map((item) => item.knowledgePoint)));
  const visibleQuestions = questions.filter((item) =>
    (filters.subject === "全部" || item.subject === filters.subject) &&
    (filters.status === "全部" || item.masteryStatus === filters.status) &&
    (filters.knowledgePoint === "全部" || item.knowledgePoint === filters.knowledgePoint)
  );

  function switchStudent(nextId: string) {
    setStudentId(nextId);
    setQuestions(demoWrongBookRepository.getQuestions(nextId));
    setFilters({ subject: "全部", status: "全部", knowledgePoint: "全部" });
  }

  function updateStatus(questionId: string, status: MasteryStatus) {
    setQuestions((current) => demoWrongBookRepository.updateMasteryStatus(current, questionId, status));
  }

  return (
    <AppShell title="错题本演示">
      <div className={styles.demoPage}>
        <header className={styles.pageHeader}>
          <div>
            <span className={styles.eyebrow}>全高中物理化学错题管理</span>
            <h2>从整理错题，到确认真正练会</h2>
            <p>按学生、学科和掌握状态定位下一道最值得重做的题。</p>
          </div>
          <div className={styles.headerActions}>
            <Link className={styles.secondaryButton} href="/weekly-report/demo">家长周报</Link>
            <Link className={styles.primaryButton} href="/">返回练会</Link>
          </div>
        </header>

        <div className={styles.studentSwitch}>
          {students.map((item) => (
            <button
              className={item.id === studentId ? styles.studentActive : ""}
              key={item.id}
              onClick={() => switchStudent(item.id)}
              type="button"
            >
              <strong>{item.name}</strong>
              <span>{item.grade}</span>
            </button>
          ))}
        </div>

        <section className={styles.metricGrid} aria-label="本周概览">
          <div className={styles.metric}><span>本周错题</span><strong>{summary.total}</strong><small>道</small></div>
          <div className={[styles.metric, styles.amber].join(" ")}><span>今天待重做</span><strong>{summary.dueCount}</strong><small>道</small></div>
          <div className={[styles.metric, styles.red].join(" ")}><span>仍未掌握</span><strong>{summary.unresolvedCount}</strong><small>道</small></div>
          <div className={[styles.metric, styles.green].join(" ")}><span>当前掌握率</span><strong>{summary.masteryRate}</strong><small>%</small></div>
        </section>

        <section className={styles.todaySection}>
          <div className={styles.sectionHeading}>
            <div><span className={styles.sectionIndex}>01</span><h3>今天优先重做</h3></div>
            <span>{student.focus}</span>
          </div>
          <div className={styles.priorityList}>
            {summary.priorityQuestions.slice(0, 3).map((question, index) => (
              <button className={styles.priorityRow} key={question.id} onClick={() => setSelected(question)} type="button">
                <span className={styles.priorityNumber}>{index + 1}</span>
                <span className={visualClass(question.visual, true)}>{visualLabels[question.visual]}</span>
                <span className={styles.priorityCopy}>
                  <strong>{question.title}</strong>
                  <small>{question.knowledgePoint} · {question.mistakeTypes[0]}</small>
                </span>
                <span className={styles.dueLabel}>{question.nextReviewLabel}</span>
              </button>
            ))}
          </div>
        </section>

        <section className={styles.listSection}>
          <div className={styles.sectionHeading}>
            <div><span className={styles.sectionIndex}>02</span><h3>错题清单</h3></div>
            <span>当前显示 {visibleQuestions.length} 道</span>
          </div>
          <div className={styles.filterBar}>
            <div className={styles.subjectTabs}>
              {(["全部", "物理", "化学"] as const).map((subject) => (
                <button
                  className={filters.subject === subject ? styles.filterActive : ""}
                  key={subject}
                  onClick={() => setFilters((current) => ({ ...current, subject }))}
                  type="button"
                >{subject}</button>
              ))}
            </div>
            <label>
              <span>掌握状态</span>
              <select
                value={filters.status}
                onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value as WrongBookFilters["status"] }))}
              >
                <option>全部</option>
                {statuses.map((status) => <option key={status}>{status}</option>)}
              </select>
            </label>
            <label>
              <span>知识点</span>
              <select
                value={filters.knowledgePoint}
                onChange={(event) => setFilters((current) => ({ ...current, knowledgePoint: event.target.value }))}
              >
                <option>全部</option>
                {knowledgeOptions.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
          </div>

          <div className={styles.questionList}>
            {visibleQuestions.map((question) => (
              <article className={styles.questionRow} key={question.id}>
                <span className={visualClass(question.visual)}>{visualLabels[question.visual]}</span>
                <div className={styles.questionMain}>
                  <div className={styles.questionTopline}>
                    <div>
                      <span className={question.subject === "物理" ? styles.physics : styles.chemistry}>{question.subject}</span>
                      <small>{question.createdAt}</small>
                    </div>
                    <span className={statusClass(question.masteryStatus)}>{question.masteryStatus}</span>
                  </div>
                  <h4>{question.title}</h4>
                  <p>{question.excerpt}</p>
                  <div className={styles.metaLine}>
                    <strong>{question.knowledgePoint}</strong>
                    {question.mistakeTypes.map((type) => <span key={type}>{type}</span>)}
                  </div>
                </div>
                <div className={styles.questionActions}>
                  <small>下次复习：{question.nextReviewLabel}</small>
                  <div className={styles.statusControl} aria-label="掌握状态">
                    {statuses.map((status) => (
                      <button
                        className={question.masteryStatus === status ? styles.statusSelected : ""}
                        key={status}
                        onClick={() => updateStatus(question.id, status)}
                        type="button"
                      >{status}</button>
                    ))}
                  </div>
                  <button className={styles.textButton} onClick={() => setSelected(question)} type="button">查看诊断摘要</button>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
      {selected ? <QuestionDialog question={selected} onClose={() => setSelected(null)} /> : null}
    </AppShell>
  );
}

export function WeeklyReportDemo() {
  const students = useMemo(() => demoWrongBookRepository.getStudents(), []);
  const [studentId, setStudentId] = useState(students[1].id);
  const student = students.find((item) => item.id === studentId) || students[1];
  const summary = buildWeeklySummary(student, demoWrongBookRepository.getQuestions(student.id));

  return (
    <div className={styles.weeklyShell}>
      <BrandHeader links={[{ href: "/wrongbook/demo", label: "错题本演示" }]} />
      <main className={styles.weeklyMain}>
        <div className={styles.reportActions}>
          <label>
            <span>选择学生</span>
            <select value={studentId} onChange={(event) => setStudentId(event.target.value)}>
              {students.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.grade}</option>)}
            </select>
          </label>
          <Link href={"/wrongbook/demo?studentId=" + studentId}>查看错题本</Link>
          <button onClick={() => window.print()} type="button">打印周报</button>
        </div>

        <article className={styles.reportPaper}>
          <header className={styles.reportHeader}>
            <div>
              <span className={styles.eyebrow}>练会物化 · 本周学习反馈</span>
              <h1>物理化学错题复盘周报</h1>
              <p>把本周真正卡住的地方，变成下一周清晰的训练计划。</p>
            </div>
            <div className={styles.reportStudent}>
              <strong>{student.name}</strong>
              <span>{student.grade} · {student.className}</span>
              <small>生成日期：2026年7月16日</small>
            </div>
          </header>

          <div className={styles.reportMetricGrid}>
            <div><span>本周整理</span><strong>{summary.total} 道</strong></div>
            <div><span>已练会</span><strong>{summary.masteredCount} 道</strong></div>
            <div><span>待巩固</span><strong>{summary.unresolvedCount} 道</strong></div>
            <div><span>当前掌握率</span><strong>{summary.masteryRate}%</strong></div>
          </div>

          <section className={styles.reportSection}>
            <div className={styles.reportSectionTitle}><span>01</span><h2>给家长的本周摘要</h2></div>
            <p className={styles.parentSummary}>{summary.parentSummary}</p>
          </section>

          <div className={styles.reportSplit}>
            <section className={styles.reportSection}>
              <div className={styles.reportSectionTitle}><span>02</span><h2>高频错因</h2></div>
              <ol className={styles.rankedList}>
                {summary.topMistakes.map((item, index) => (
                  <li key={item.label}><span>{index + 1}</span><strong>{item.label}</strong><em>{item.count} 次</em></li>
                ))}
              </ol>
            </section>
            <section className={styles.reportSection}>
              <div className={styles.reportSectionTitle}><span>03</span><h2>薄弱知识点</h2></div>
              <ul className={styles.knowledgeList}>
                {summary.weakKnowledgePoints.map((item) => (
                  <li key={item.label}><strong>{item.label}</strong><span>{item.count} 道相关错题</span></li>
                ))}
              </ul>
            </section>
          </div>

          <section className={styles.reportSection}>
            <div className={styles.reportSectionTitle}><span>04</span><h2>本周重点重做题</h2></div>
            <div className={styles.reportQuestionList}>
              {summary.priorityQuestions.map((question, index) => (
                <div key={question.id}>
                  <span>{index + 1}</span>
                  <div><strong>{question.title}</strong><p>{question.correction}</p></div>
                  <em>{question.nextReviewLabel}</em>
                </div>
              ))}
            </div>
          </section>

          <div className={styles.reportSplit}>
            <section className={styles.reportSection}>
              <div className={styles.reportSectionTitle}><span>05</span><h2>学科分布</h2></div>
              <div className={styles.subjectDistribution}>
                <div><strong>物理 {summary.physicsCount} 道</strong><span>重点看模型和过程</span></div>
                <div><strong>化学 {summary.chemistryCount} 道</strong><span>重点看条件和关系</span></div>
              </div>
            </section>
            <section className={styles.reportSection}>
              <div className={styles.reportSectionTitle}><span>06</span><h2>下一周训练计划</h2></div>
              <ul className={styles.planList}>
                {summary.nextPlan.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </section>
          </div>

          <footer className={styles.reportFooter}>
            <strong>建议：先重做，再看解析；能说出原错误入口，才算真正练会。</strong>
            <span>本页为错题本销售演示数据</span>
          </footer>
        </article>
      </main>
    </div>
  );
}
