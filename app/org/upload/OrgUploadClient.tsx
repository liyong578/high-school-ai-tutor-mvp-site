"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  defaultOrgStudents,
  getOrgStudents,
  type OrgStudent
} from "@/lib/orgStudents";
import {
  createOrgMockReport,
  getOrgReports,
  saveOrgReports
} from "@/lib/orgReports";
import styles from "./org-upload.module.css";

type UploadForm = {
  studentId: string;
  grade: OrgStudent["grade"];
  subject: OrgStudent["subject"];
  file: File | null;
};

export default function OrgUploadClient() {
  const router = useRouter();
  const [students, setStudents] = useState<OrgStudent[]>(defaultOrgStudents);
  const [form, setForm] = useState<UploadForm>({
    studentId: defaultOrgStudents[0]?.id ?? "",
    grade: defaultOrgStudents[0]?.grade ?? "高二",
    subject: defaultOrgStudents[0]?.subject ?? "物理",
    file: null
  });
  const [status, setStatus] = useState("");

  useEffect(() => {
    const nextStudents = getOrgStudents();
    setStudents(nextStudents);
    const firstStudent = nextStudents[0];
    if (firstStudent) {
      setForm((current) => ({
        ...current,
        studentId: current.studentId || firstStudent.id,
        grade: firstStudent.grade,
        subject: firstStudent.subject
      }));
    }
  }, []);

  const selectedStudent = useMemo(
    () => students.find((student) => student.id === form.studentId) ?? students[0],
    [form.studentId, students]
  );

  function handleStudentChange(studentId: string) {
    const nextStudent = students.find((student) => student.id === studentId);
    setForm((current) => ({
      ...current,
      studentId,
      grade: nextStudent?.grade ?? current.grade,
      subject: nextStudent?.subject ?? current.subject
    }));
    setStatus("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedStudent) {
      setStatus("请先添加学生，再上传错题");
      return;
    }

    if (!form.file) {
      setStatus("请先选择 1 张错题图片");
      return;
    }

    const nextReport = createOrgMockReport({
      student: selectedStudent,
      grade: form.grade,
      subject: form.subject,
      imageFileName: form.file.name
    });

    saveOrgReports([nextReport, ...getOrgReports()]);
    setStatus("报告记录已生成");
    router.push("/org/reports");
  }

  return (
    <main className={styles.pageShell}>
      <section className={styles.uploadCard}>
        <div className={styles.headerRow}>
          <div>
            <p>机构错题上传</p>
            <h1>上传错题并生成报告记录</h1>
          </div>
          <div className={styles.headerLinks}>
            <Link href="/org/students">学生管理</Link>
            <Link href="/org/reports">报告列表</Link>
          </div>
        </div>

        <form className={styles.formGrid} onSubmit={handleSubmit}>
          <label>
            <span>选择学生</span>
            <select value={form.studentId} onChange={(event) => handleStudentChange(event.target.value)}>
              {students.map((student) => (
                <option key={student.id} value={student.id}>{student.studentName} · {student.className}</option>
              ))}
            </select>
          </label>

          <label>
            <span>学科</span>
            <select value={form.subject} onChange={(event) => setForm((current) => ({ ...current, subject: event.target.value as OrgStudent["subject"] }))}>
              <option>物理</option>
              <option>化学</option>
            </select>
          </label>

          <label>
            <span>年级</span>
            <select value={form.grade} onChange={(event) => setForm((current) => ({ ...current, grade: event.target.value as OrgStudent["grade"] }))}>
              <option>高一</option>
              <option>高二</option>
              <option>高三</option>
            </select>
          </label>

          <label className={styles.fileField}>
            <span>上传 1 张错题图片</span>
            <input accept="image/*" type="file" onChange={(event) => setForm((current) => ({ ...current, file: event.target.files?.[0] ?? null }))} />
            <small>{form.file ? form.file.name : "支持拍照图片或相册图片，第一版先生成机构报告记录。"}</small>
          </label>

          <div className={styles.studentPreview}>
            <strong>当前学生</strong>
            <p>{selectedStudent ? `${selectedStudent.studentName}｜${selectedStudent.grade}｜${selectedStudent.subject}｜${selectedStudent.className}` : "暂无学生，请先到学生管理中新增学生。"}</p>
          </div>

          <div className={styles.actions}>
            <button type="submit">生成报告记录</button>
            {status ? <span>{status}</span> : null}
          </div>
        </form>
      </section>
    </main>
  );
}
