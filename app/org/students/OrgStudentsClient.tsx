"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  createOrgStudent,
  defaultOrgStudents,
  normalizeOrgStudents,
  ORG_STUDENTS_STORAGE_KEY,
  type OrgStudent,
  type OrgStudentInput
} from "@/lib/orgStudents";
import styles from "./org-students.module.css";

const initialForm: OrgStudentInput = {
  studentName: "",
  grade: "高二",
  subject: "物理",
  className: "物理A班",
  parentContact: ""
};

export default function OrgStudentsClient() {
  const [students, setStudents] = useState<OrgStudent[]>(defaultOrgStudents);
  const [form, setForm] = useState<OrgStudentInput>(initialForm);
  const [status, setStatus] = useState("");

  useEffect(() => {
    try {
      const stored = localStorage.getItem(ORG_STUDENTS_STORAGE_KEY);
      if (!stored) return;
      setStudents(normalizeOrgStudents(JSON.parse(stored)));
    } catch {
      setStudents(defaultOrgStudents);
    }
  }, []);

  const summary = useMemo(() => {
    const physicsCount = students.filter((item) => item.subject === "物理").length;
    const chemistryCount = students.filter((item) => item.subject === "化学").length;
    return { total: students.length, physicsCount, chemistryCount };
  }, [students]);

  function updateField<K extends keyof OrgStudentInput>(key: K, value: OrgStudentInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setStatus("");
  }

  function saveStudents(nextStudents: OrgStudent[]) {
    setStudents(nextStudents);
    localStorage.setItem(ORG_STUDENTS_STORAGE_KEY, JSON.stringify(nextStudents));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!form.studentName.trim()) {
      setStatus("请先填写学生姓名");
      return;
    }

    if (!form.className.trim()) {
      setStatus("请先填写班级名称");
      return;
    }

    const nextStudent = createOrgStudent(form);
    saveStudents([nextStudent, ...students]);
    setForm(initialForm);
    setStatus("学生已添加");
  }

  return (
    <main className={styles.pageShell}>
      <section className={styles.managerCard}>
        <div className={styles.headerRow}>
          <div>
            <p>机构学生管理</p>
            <h1>学生列表</h1>
          </div>
          <div className={styles.headerLinks}>
            <Link href="/org/settings">机构设置</Link>
            <Link href="/report/demo-org">样例报告</Link>
          </div>
        </div>

        <div className={styles.summaryGrid}>
          <div><span>学生总数</span><strong>{summary.total}</strong></div>
          <div><span>物理</span><strong>{summary.physicsCount}</strong></div>
          <div><span>化学</span><strong>{summary.chemistryCount}</strong></div>
        </div>

        <form className={styles.formGrid} onSubmit={handleSubmit}>
          <label>
            <span>学生姓名</span>
            <input value={form.studentName} onChange={(event) => updateField("studentName", event.target.value)} placeholder="例如：张同学" />
          </label>

          <label>
            <span>年级</span>
            <select value={form.grade} onChange={(event) => updateField("grade", event.target.value as OrgStudentInput["grade"])}>
              <option>高一</option>
              <option>高二</option>
              <option>高三</option>
            </select>
          </label>

          <label>
            <span>学科</span>
            <select value={form.subject} onChange={(event) => updateField("subject", event.target.value as OrgStudentInput["subject"])}>
              <option>物理</option>
              <option>化学</option>
            </select>
          </label>

          <label>
            <span>班级名称</span>
            <input value={form.className} onChange={(event) => updateField("className", event.target.value)} placeholder="例如：物理A班" />
          </label>

          <label className={styles.fullWidth}>
            <span>家长联系方式，可选</span>
            <input value={form.parentContact} onChange={(event) => updateField("parentContact", event.target.value)} placeholder="手机号或微信号" />
          </label>

          <div className={styles.actions}>
            <button type="submit">新增学生</button>
            {status ? <span>{status}</span> : null}
          </div>
        </form>

        <section className={styles.listSection}>
          <div className={styles.listHeader}>
            <h2>当前学生</h2>
            <p>第一版只做新增和查看，后续再接编辑、删除和正式数据库。</p>
          </div>

          <div className={styles.tableWrap}>
            <table>
              <thead>
                <tr>
                  <th>学生姓名</th>
                  <th>年级</th>
                  <th>学科</th>
                  <th>班级名称</th>
                  <th>家长联系方式</th>
                  <th>添加时间</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student) => (
                  <tr key={student.id}>
                    <td><strong>{student.studentName}</strong></td>
                    <td>{student.grade}</td>
                    <td><span className={styles.subjectPill}>{student.subject}</span></td>
                    <td>{student.className}</td>
                    <td>{student.parentContact || "-"}</td>
                    <td>{student.createdAt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </section>
    </main>
  );
}
