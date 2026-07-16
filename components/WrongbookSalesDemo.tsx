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

const intakeSteps = [
  { title: "拍照收录", copy: "各科错题拍一张即可进入错题库，不要求学生重新抄题。" },
  { title: "AI 分析归类", copy: "自动提取学科、知识点、错因标签、题型和掌握状态。" },
  { title: "定位错误入口", copy: "每道题保留当时想错的入口、正确判断入口和防错提醒。" },
  { title: "生成解决计划", copy: "每天只推最该重做的 3 道题，并自动安排下次复习。" }
];

const aiResultRows = [
  ["识别题目", "含电表的动态电路，滑片移动后判断电表示数变化"],
  ["自动归类", "物理 · 闭合电路欧姆定律 · 电路连接关系误读"],
  ["错误入口", "先看局部支路电流，忽略总电阻和路端电压的变化顺序"],
  ["正确入口", "总电阻 -> 总电流 -> 路端电压 -> 支路电流"],
  ["复习安排", "今天重做，若仍不会则明天继续出现，已练会后 14 天抽查" ]
];

const parentActionRows = [
  ["不要做", "不要让孩子一次翻完整本错题，也不要只追问答案对不对。"],
  ["先做", "让孩子先完成本周最该重做的 3-5 道题。"],
  ["怎么问", "问他这题当时错在哪里，下次看到什么条件要警觉。"],
  ["看结果", "看未掌握是否减少、同类错因是否反复出现。" ]
];

const painRows = [
  ["没时间整理，拖到考试前", "降低记录成本", "拍照即收录，不要求抄题"],
  ["看错题不是看答案，是看思路", "找到错误入口", "错因标签、错误思路、正确路径"],
  ["每科很多本，不知道怎么看", "自动归类和筛选", "按科目、知识点、错因、掌握状态整理"],
  ["周末统一收录本周错题", "固定复盘节奏", "每周错题清单和周复盘报告"],
  ["纸质本空间有限、不方便翻", "随时检索与打印", "手机错题库、A4周报、考前清单"],
  ["错题很多，复习不过来", "告诉学生先复习什么", "本周最该重做的 3-5 题" ]
];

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
          <strong>我的错误入口</strong>
          <p>{question.diagnosis}</p>
        </div>
        <div className={styles.dialogBlock}>
          <strong>正确判断入口</strong>
          <p>{question.correction}</p>
        </div>
        <div className={styles.dialogBlock}>
          <strong>下次防错提醒</strong>
          <p>看到“{question.knowledgePoint}”相关条件时，先停下来检查：{question.mistakeTypes.join("、")}。</p>
        </div>
        <div className={styles.dialogFooter}>
          <span className={statusClass(question.masteryStatus)}>{question.masteryStatus}</span>
          <Link href={"/weekly-report/demo?studentId=" + question.studentId}>查看家长周复盘</Link>
        </div>
      </section>
    </div>
  );
}

function SubjectReport({
  subject,
  questions
}: {
  subject: "物理" | "化学";
  questions: DemoWrongQuestion[];
}) {
  const subjectQuestions = questions.filter((item) => item.subject === subject);
  const unresolved = subjectQuestions.filter((item) => item.masteryStatus !== "已练会");
  const topKnowledge = unresolved[0]?.knowledgePoint || "暂无薄弱知识点";
  const topMistake = unresolved[0]?.mistakeTypes[0] || "暂无高频错因";

  return (
    <div className={styles.subjectReport}>
      <div>
        <span className={subject === "物理" ? styles.physics : styles.chemistry}>{subject}</span>
        <strong>{subjectQuestions.length} 道错题</strong>
      </div>
      <p>主要卡在：{topKnowledge}</p>
      <small>优先解决：{topMistake}</small>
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
  const todayQuestions = summary.priorityQuestions.slice(0, 3);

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
        <header className={styles.studentHero}>
          <div className={styles.heroCopy}>
            <span className={styles.eyebrow}>个人学生错题闭环演示</span>
            <h2>{student.name}，今天只需要重做 {todayQuestions.length} 道题</h2>
            <p>预计 12 分钟完成。练会不让孩子抄更多错题，而是每天告诉他最该重做哪几道，以及每道题真正错在哪里。</p>
            <div className={styles.heroActions}>
              <button type="button">拍照收错题</button>
              <Link href="/weekly-report/demo">给家长看周复盘</Link>
            </div>
          </div>
          <div className={styles.heroPanel} aria-label="今日任务概览">
            <strong>今日任务</strong>
            <span>{summary.dueCount} 道待重做</span>
            <small>先做最有价值的题，不翻完整本错题。</small>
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

        <section className={styles.intakeSection}>
          <div className={styles.sectionHeading}>
            <div><span className={styles.sectionIndex}>01</span><h3>各科错题上传后，AI 自动整理成可执行计划</h3></div>
            <span>演示数据模拟真实流程</span>
          </div>
          <div className={styles.stepGrid}>
            {intakeSteps.map((step, index) => (
              <div className={styles.stepCard} key={step.title}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <strong>{step.title}</strong>
                <p>{step.copy}</p>
              </div>
            ))}
          </div>
        </section>

        <section className={styles.aiResultSection}>
          <div className={styles.sectionHeading}>
            <div><span className={styles.sectionIndex}>02</span><h3>上传一张题后，整理结果应该长这样</h3></div>
            <span>减少人工抄写和人工分类</span>
          </div>
          <div className={styles.aiResultGrid}>
            <div className={styles.captureCard}>
              <span>拍照原题</span>
              <strong>含电表的动态电路</strong>
              <p>学生只需要拍照上传，题干、图形信息和自己的卡住点进入错题库。</p>
            </div>
            <div className={styles.analysisCard}>
              {aiResultRows.map(([label, value]) => (
                <div className={styles.aiResultRow} key={label}>
                  <strong>{label}</strong>
                  <span>{value}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.todaySection}>
          <div className={styles.sectionHeading}>
            <div><span className={styles.sectionIndex}>03</span><h3>今天重做这 3 道</h3></div>
            <span>{student.focus}</span>
          </div>
          <div className={styles.dailyTaskGrid}>
            {todayQuestions.map((question, index) => (
              <article className={styles.dailyTask} key={question.id}>
                <div className={styles.taskTopline}>
                  <span className={styles.priorityNumber}>{index + 1}</span>
                  <span className={visualClass(question.visual, true)}>{visualLabels[question.visual]}</span>
                  <span className={statusClass(question.masteryStatus)}>{question.masteryStatus}</span>
                </div>
                <h4>{question.title}</h4>
                <p>{question.excerpt}</p>
                <dl>
                  <div><dt>我的错误入口</dt><dd>{question.diagnosis}</dd></div>
                  <div><dt>正确判断入口</dt><dd>{question.correction}</dd></div>
                  <div><dt>下次防错提醒</dt><dd>先检查 {question.knowledgePoint}，再动手计算。</dd></div>
                </dl>
                <div className={styles.statusControl} aria-label="重做结果">
                  {statuses.map((status) => (
                    <button
                      className={question.masteryStatus === status ? styles.statusSelected : ""}
                      key={status}
                      onClick={() => updateStatus(question.id, status)}
                      type="button"
                    >{status}</button>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className={styles.analysisSection}>
          <div className={styles.sectionHeading}>
            <div><span className={styles.sectionIndex}>04</span><h3>各科错题报告和解决计划</h3></div>
            <span>不只保存题目，还要知道先补哪里</span>
          </div>
          <div className={styles.reportPreviewGrid}>
            <SubjectReport subject="物理" questions={questions} />
            <SubjectReport subject="化学" questions={questions} />
            <div className={styles.planPanel}>
              <strong>本周解决计划</strong>
              <ul>
                {summary.nextPlan.slice(0, 3).map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          </div>
        </section>

        <section className={styles.painSection}>
          <div className={styles.sectionHeading}>
            <div><span className={styles.sectionIndex}>05</span><h3>围绕真实错题本痛点做演示</h3></div>
            <span>个人学生和家长视角</span>
          </div>
          <div className={styles.painTable}>
            <div className={styles.painHeader}><strong>评论里的问题</strong><strong>真正需求</strong><strong>练会应该提供</strong></div>
            {painRows.map(([problem, need, solution]) => (
              <div className={styles.painRow} key={problem}>
                <span>{problem}</span><span>{need}</span><span>{solution}</span>
              </div>
            ))}
          </div>
        </section>

        <section className={styles.listSection}>
          <div className={styles.sectionHeading}>
            <div><span className={styles.sectionIndex}>06</span><h3>我的错题库</h3></div>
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
                  <button className={styles.textButton} onClick={() => setSelected(question)} type="button">查看错因入口</button>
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
  const questions = demoWrongBookRepository.getQuestions(student.id);
  const summary = buildWeeklySummary(student, questions);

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
          <Link href={"/wrongbook/demo?studentId=" + studentId}>查看今日错题</Link>
          <button onClick={() => window.print()} type="button">打印周报</button>
        </div>

        <article className={styles.reportPaper}>
          <header className={styles.reportHeader}>
            <div>
              <span className={styles.eyebrow}>练会物化 · 家长周复盘</span>
              <h1>{student.name}本周错题解决报告</h1>
              <p>家长不需要看技术过程，只需要知道孩子卡在哪里、下周先做什么。</p>
            </div>
            <div className={styles.reportStudent}>
              <strong>{student.name}</strong>
              <span>{student.grade} · {student.className}</span>
              <small>生成日期：2026年7月16日</small>
            </div>
          </header>

          <div className={styles.reportMetricGrid}>
            <div><span>本周收录</span><strong>{summary.total} 道</strong></div>
            <div><span>已练会</span><strong>{summary.masteredCount} 道</strong></div>
            <div><span>还需巩固</span><strong>{summary.unresolvedCount} 道</strong></div>
            <div><span>掌握率</span><strong>{summary.masteryRate}%</strong></div>
          </div>

          <section className={styles.reportSection}>
            <div className={styles.reportSectionTitle}><span>01</span><h2>本周一句话结论</h2></div>
            <p className={styles.parentSummary}>{summary.parentSummary}</p>
          </section>

          <div className={styles.reportSplit}>
            <section className={styles.reportSection}>
              <div className={styles.reportSectionTitle}><span>02</span><h2>孩子主要错在哪里</h2></div>
              <ol className={styles.rankedList}>
                {summary.topMistakes.map((item, index) => (
                  <li key={item.label}><span>{index + 1}</span><strong>{item.label}</strong><em>{item.count} 次</em></li>
                ))}
              </ol>
            </section>
            <section className={styles.reportSection}>
              <div className={styles.reportSectionTitle}><span>03</span><h2>各科薄弱点</h2></div>
              <div className={styles.weeklySubjectCards}>
                <SubjectReport subject="物理" questions={questions} />
                <SubjectReport subject="化学" questions={questions} />
              </div>
            </section>
          </div>

          <section className={styles.reportSection}>
            <div className={styles.reportSectionTitle}><span>04</span><h2>下周只先解决这几件事</h2></div>
            <ul className={styles.planList}>
              {summary.nextPlan.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </section>

          <section className={styles.reportSection}>
            <div className={styles.reportSectionTitle}><span>05</span><h2>家长这周怎么帮</h2></div>
            <div className={styles.parentActionGrid}>
              {parentActionRows.map(([label, copy]) => (
                <div key={label}>
                  <strong>{label}</strong>
                  <p>{copy}</p>
                </div>
              ))}
            </div>
          </section>

          <section className={styles.reportSection}>
            <div className={styles.reportSectionTitle}><span>06</span><h2>最该重做的题</h2></div>
            <div className={styles.reportQuestionList}>
              {summary.priorityQuestions.slice(0, 5).map((question, index) => (
                <div key={question.id}>
                  <span>{index + 1}</span>
                  <div>
                    <strong>{question.title}</strong>
                    <p>错误入口：{question.diagnosis}</p>
                    <p>正确入口：{question.correction}</p>
                  </div>
                  <em>{question.nextReviewLabel}</em>
                </div>
              ))}
            </div>
          </section>

          <footer className={styles.reportFooter}>
            <strong>建议：不要追求一次看完全部错题，先把本周最该重做的 3-5 道真正练会。</strong>
            <span>本页为个人学生/家长错题本演示数据</span>
          </footer>
        </article>
      </main>
    </div>
  );
}
