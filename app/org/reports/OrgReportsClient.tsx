"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  defaultOrgReports,
  getOrgReports,
  getOrgReportStatusLabel,
  type OrgReport
} from "@/lib/orgReports";
import styles from "./org-reports.module.css";

export default function OrgReportsClient() {
  const [reports, setReports] = useState<OrgReport[]>(defaultOrgReports);

  useEffect(() => {
    setReports(getOrgReports());
  }, []);

  const summary = useMemo(() => {
    const completedCount = reports.filter((report) => report.status === "completed").length;
    const reviewCount = reports.filter((report) => report.status === "review" || report.status === "pending").length;
    return { total: reports.length, completedCount, reviewCount };
  }, [reports]);

  return (
    <main className={styles.pageShell}>
      <section className={styles.reportsCard}>
        <div className={styles.headerRow}>
          <div>
            <p>机构报告管理</p>
            <h1>报告列表</h1>
          </div>
          <div className={styles.headerLinks}>
            <Link href="/org/upload">上传错题</Link>
            <Link href="/org/students">学生管理</Link>
            <Link href="/org/settings">机构设置</Link>
          </div>
        </div>

        <div className={styles.summaryGrid}>
          <div><span>报告总数</span><strong>{summary.total}</strong></div>
          <div><span>已完成</span><strong>{summary.completedCount}</strong></div>
          <div><span>待处理</span><strong>{summary.reviewCount}</strong></div>
        </div>

        <div className={styles.tableWrap}>
          <table>
            <thead>
              <tr>
                <th>学生姓名</th>
                <th>年级</th>
                <th>学科</th>
                <th>班级</th>
                <th>创建时间</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((report) => (
                <tr key={report.id}>
                  <td><strong>{report.studentName}</strong></td>
                  <td>{report.grade}</td>
                  <td><span className={styles.subjectPill}>{report.subject}</span></td>
                  <td>{report.className}</td>
                  <td>{report.createdAt}</td>
                  <td><span className={`${styles.statusPill} ${styles[report.status]}`}>{getOrgReportStatusLabel(report.status)}</span></td>
                  <td><Link className={styles.viewLink} href={`/report/demo-org?reportId=${encodeURIComponent(report.id)}`}>查看报告</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
