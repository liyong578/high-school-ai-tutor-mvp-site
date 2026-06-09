import Link from "next/link";
import AppShell from "@/components/AppShell";
import HeroCard from "@/components/HeroCard";
import HomeDiagnosisCard from "@/components/HomeDiagnosisCard";
import ToolboxCard from "@/components/ToolboxCard";
import styles from "./home.module.css";

const reportStats = [
  { label: "科目", value: "物理 / 化学", icon: "科" },
  { label: "章节", value: "自动识别", icon: "章" },
  { label: "知识点", value: "错因定位", icon: "点" },
  { label: "难度", value: "分层训练", icon: "阶" }
];

const practiceItems = [
  { title: "基础巩固题", desc: "先确认核心概念是否理解", tag: "基础" },
  { title: "同难度变式题", desc: "换情境练同一个考点", tag: "中等" },
  { title: "易错陷阱题", desc: "专门检查是否还会犯原错", tag: "进阶" }
];

export default function HomePage() {
  return (
    <AppShell title="练会物化">
      <div className={styles.homeLayout}>
        <div className={styles.mainStack}>
          <div className={styles.heroSlot}>
            <HeroCard />
          </div>

          <div className={styles.summaryRow}>
            <section className={`lh-card lh-report-preview-card ${styles.reportSlot}`}>
              <div className="lh-section-head">
                <h2>错因诊断报告</h2>
                <p>先理解错在哪里，再进入针对练习</p>
              </div>
              <div className="lh-stat-grid">
                {reportStats.map((item) => (
                  <div className="lh-stat-card" key={item.label}>
                    <span>{item.icon}</span>
                    <small>{item.label}</small>
                    <strong>{item.value}</strong>
                  </div>
                ))}
              </div>
            </section>

            <section className={`lh-card ${styles.mistakeSlot}`}>
              <div className="lh-section-head">
                <h2>你为什么会错</h2>
                <p>定位真正错因，而不是只给答案</p>
              </div>
              <div className="lh-tags">
                <span>概念混淆</span>
                <span>受力分析漏力</span>
                <span>条件判断遗漏</span>
              </div>
              <p className={styles.summaryText}>系统会结合你的答案和卡住点，找出本题真正需要补上的地方。</p>
            </section>

            <section className={`lh-card lh-parent-card ${styles.parentSlot}`}>
              <div className="lh-section-head">
                <h2>家长摘要</h2>
                <p>家长也能看懂的学习反馈</p>
              </div>
              <p>孩子本次主要卡在【受力分析】和【概念理解】，建议先完成 3 道同类题训练。</p>
              <Link className="lh-outline-button" href="/report">查看完整学情报告</Link>
            </section>
          </div>

          <section className={`lh-card lh-practice-preview-card ${styles.practiceSlot}`}>
            <div className="lh-section-head">
              <h2>针对练习</h2>
              <p>为你推荐 3 道相似题，巩固薄弱点</p>
            </div>
            <div className="lh-practice-preview-list">
              {practiceItems.map((item) => (
                <div className="lh-practice-row" key={item.title}>
                  <span className="lh-row-icon">练</span>
                  <div>
                    <strong>{item.title}</strong>
                    <p>{item.desc}</p>
                  </div>
                  <span className="lh-level-pill">{item.tag}</span>
                </div>
              ))}
            </div>
          </section>

          <div className={styles.toolboxSlot}>
            <ToolboxCard />
          </div>
        </div>

        <aside className={styles.sideStack}>
          <div className={styles.uploadSlot}>
            <HomeDiagnosisCard />
          </div>
        </aside>
      </div>
    </AppShell>
  );
}
