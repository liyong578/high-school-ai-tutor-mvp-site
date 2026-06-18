import { type OrgStudent } from "./orgStudents";

export type OrgReportStatus = "pending" | "review" | "completed" | "failed";

export type OrgReport = {
  id: string;
  studentId: string;
  studentName: string;
  grade: "高一" | "高二" | "高三";
  subject: "物理" | "化学";
  className: string;
  imageFileName: string;
  createdAt: string;
  status: OrgReportStatus;
};

export type OrgReportInput = {
  student: OrgStudent;
  grade: OrgReport["grade"];
  subject: OrgReport["subject"];
  imageFileName: string;
};

export const ORG_REPORTS_STORAGE_KEY = "lianhuiOrgReports";

export const defaultOrgReports: OrgReport[] = [
  {
    id: "demo-report-zhang",
    studentId: "demo-zhang",
    studentName: "张同学",
    grade: "高二",
    subject: "物理",
    className: "物理A班",
    imageFileName: "样例错题图片.jpg",
    createdAt: "2026-06-18",
    status: "completed"
  }
];

export function getOrgReports(): OrgReport[] {
  if (typeof window === "undefined") return defaultOrgReports;

  try {
    const stored = localStorage.getItem(ORG_REPORTS_STORAGE_KEY);
    if (!stored) return defaultOrgReports;
    return normalizeOrgReports(JSON.parse(stored));
  } catch {
    return defaultOrgReports;
  }
}

export function saveOrgReports(reports: OrgReport[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(ORG_REPORTS_STORAGE_KEY, JSON.stringify(normalizeOrgReports(reports)));
}

export function getOrgReportById(reportId: string | null): OrgReport | null {
  if (!reportId) return null;
  return getOrgReports().find((report) => report.id === reportId) ?? null;
}

export function createOrgMockReport(input: OrgReportInput): OrgReport {
  return {
    id: `org-report-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    studentId: input.student.id,
    studentName: input.student.studentName,
    grade: input.grade,
    subject: input.subject,
    className: input.student.className,
    imageFileName: input.imageFileName,
    createdAt: new Date().toISOString().slice(0, 10),
    status: "completed"
  };
}

export function normalizeOrgReports(value: unknown): OrgReport[] {
  if (!Array.isArray(value)) return defaultOrgReports;

  const reports = value
    .map((item) => normalizeOrgReport(item))
    .filter((item): item is OrgReport => Boolean(item));

  return reports.length ? reports : defaultOrgReports;
}

export function getOrgReportStatusLabel(status: OrgReportStatus) {
  const labels: Record<OrgReportStatus, string> = {
    pending: "待处理",
    review: "待复核",
    completed: "已完成",
    failed: "生成失败"
  };
  return labels[status];
}

function normalizeOrgReport(value: unknown): OrgReport | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Partial<OrgReport>;
  const studentName = typeof record.studentName === "string" ? record.studentName.trim() : "";
  const className = typeof record.className === "string" ? record.className.trim() : "";

  if (!studentName || !className) return null;

  return {
    id: typeof record.id === "string" && record.id ? record.id : `org-report-${Date.now()}`,
    studentId: typeof record.studentId === "string" ? record.studentId : "",
    studentName,
    grade: record.grade === "高一" || record.grade === "高三" ? record.grade : "高二",
    subject: record.subject === "化学" ? "化学" : "物理",
    className,
    imageFileName: typeof record.imageFileName === "string" && record.imageFileName ? record.imageFileName : "错题图片.jpg",
    createdAt: typeof record.createdAt === "string" && record.createdAt ? record.createdAt : new Date().toISOString().slice(0, 10),
    status: isOrgReportStatus(record.status) ? record.status : "completed"
  };
}

function isOrgReportStatus(value: unknown): value is OrgReportStatus {
  return value === "pending" || value === "review" || value === "completed" || value === "failed";
}
