"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { getOrgReportById, type OrgReport } from "@/lib/orgReports";
import {
  defaultOrgWhiteLabelSettings,
  getOrgBrandConfig,
  type OrgWhiteLabelSettings
} from "@/lib/orgWhiteLabel";
import styles from "./demo-org-report.module.css";

type DemoOrgReportClientProps = {
  generatedAt: string;
};

const fallbackReport: OrgReport = {
  id: "demo-report-zhang",
  studentId: "demo-zhang",
  studentName: "张同学",
  grade: "高二",
  subject: "物理",
  className: "物理A班",
  imageFileName: "样例错题图片.jpg",
  createdAt: "2026-06-18",
  status: "completed"
};

const mistakeTags = ["受力分析问题", "条件提取问题", "模型建立问题"];
const knowledgePoints = ["共点力平衡", "库仑力方向", "三角函数关系", "相互作用力"];
const trainingItems = [
  "先完成 2 道基础受力分析题，重点标出研究对象和受力方向。",
  "再完成 2 道同类平衡问题，练习把角度条件转化为比例关系。",
  "最后做 1 道易错辨析题，区分质量比例、库仑力比例和电荷量比例。"
];

export default function DemoOrgReportClient({ generatedAt }: DemoOrgReportClientProps) {
  const searchParams = useSearchParams();
  const reportId = searchParams.get("reportId");
  const [copyStatus, setCopyStatus] = useState("");
  const [orgSettings, setOrgSettings] = useState<OrgWhiteLabelSettings>(defaultOrgWhiteLabelSettings);
  const [report, setReport] = useState<OrgReport>(fallbackReport);

  useEffect(() => {
    setOrgSettings(getOrgBrandConfig());
    setReport(getOrgReportById(reportId) ?? fallbackReport);
  }, [reportId]);

  const info = useMemo(
    () => [
      ["学生姓名", report.studentName],
      ["年级", report.grade],
      ["班级", report.className],
      ["学科", report.subject],
      ["生成时间", report.createdAt || generatedAt]
    ],
    [generatedAt, report]
  );

  function handlePrint() {
    window.print();
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyStatus("分享链接已复制");
    } catch {
      setCopyStatus("复制失败，请手动复制浏览器地址");
    }
  }

  return (
    <main className={styles.pageShell} style={{ "--org-brand-color": orgSettings.brandColor } as CSSProperties}>
      <div className={styles.actions}>
        <Link href="/org/settings">机构设置</Link>
        <Link href="/org/upload">上传错题</Link>
        <Link href="/org/reports">报告列表</Link>
        <button onClick={handlePrint} type="button">打印报告</button>
        <button onClick={handleCopyLink} type="button">复制分享链接</button>
        {copyStatus ? <span>{copyStatus}</span> : null}
      </div>

      <article className={styles.reportPaper}>
        <header className={styles.orgHeader}>
          <div className={styles.logoBox}>
            {orgSettings.institutionLogoUrl ? <img alt={`${orgSettings.institutionName} Logo`} src={orgSettings.institutionLogoUrl} /> : "LOGO"}
          </div>
          <div className={styles.orgInfo}>
            <p className={styles.orgName}>{orgSettings.institutionName}</p>
            <h1>高中{report.subject}错因诊断报告</h1>
            <p>老师：{orgSettings.teacherName}　联系电话：{orgSettings.contactPhone}</p>
          </div>
        </header>

        <section className={styles.infoGrid} aria-label="学生信息">
          {info.map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </section>

        <section className={`${styles.section} ${styles.summarySection}`}>
          <div className={styles.sectionTitle}>
            <span>01</span>
            <h2>家长摘要</h2>
          </div>
          <p>
            {report.studentName}本题主要卡在受力方向判断和条件提取上，能够看懂题意，但在把角度关系转化为力学比例时不够稳定。
            建议先补共点力平衡的基础模型，再通过同类题训练形成稳定解题步骤。
          </p>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionTitle}>
            <span>02</span>
            <h2>题目识别内容</h2>
          </div>
          <div className={styles.questionBox}>
            两绝缘轻绳一端拴着带同种电荷小球 a、b，另一端悬挂于同一点 O。静止时球 a、球 b 等高，绳子与竖直方向夹角分别为 37° 和 53°。判断下列说法正确的是哪一项。
          </div>
        </section>

        <section className={styles.twoColumn}>
          <div className={styles.section}>
            <div className={styles.sectionTitle}>
              <span>03</span>
              <h2>错因分析</h2>
            </div>
            <div className={styles.tagRow}>{mistakeTags.map((tag) => <em key={tag}>{tag}</em>)}</div>
            <p>
              学生容易把绳子角度和库仑力大小直接对应起来，忽略了两个小球之间的库仑力是一对相互作用力，大小相等、方向相反。真正出错入口是没有先确定研究对象并画出完整受力关系。
            </p>
          </div>

          <div className={styles.section}>
            <div className={styles.sectionTitle}>
              <span>04</span>
              <h2>知识点分析</h2>
            </div>
            <ul className={styles.cleanList}>{knowledgePoints.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionTitle}>
            <span>05</span>
            <h2>受力分析</h2>
          </div>
          <ol className={styles.stepList}>
            <li>分别选择小球 a、b 作为研究对象。</li>
            <li>每个小球都受到重力、绳子拉力和另一个带电小球的库仑力。</li>
            <li>水平方向由库仑力与拉力分量平衡，竖直方向由重力与拉力分量平衡。</li>
            <li>库仑力属于相互作用力，两个小球受到的库仑力大小相等。</li>
          </ol>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionTitle}>
            <span>06</span>
            <h2>同类训练建议</h2>
          </div>
          <ul className={styles.cleanList}>{trainingItems.map((item) => <li key={item}>{item}</li>)}</ul>
        </section>

        <section className={`${styles.section} ${styles.nextSection}`}>
          <div className={styles.sectionTitle}>
            <span>07</span>
            <h2>下一步学习建议</h2>
          </div>
          <p>
            本周建议完成“共点力平衡 + 电场力”小专题训练。每道题先写研究对象、受力清单和平衡方向，再列式计算。若连续 3 道同类题能独立完成，可进入更复杂的图形综合题训练。
          </p>
        </section>

        <footer className={styles.reportFooter}>
          <strong>{orgSettings.institutionName}</strong>
          <p>{orgSettings.reportFooterText}</p>
        </footer>
      </article>
    </main>
  );
}
