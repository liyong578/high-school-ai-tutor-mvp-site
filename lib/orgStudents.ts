export type OrgStudent = {
  id: string;
  studentName: string;
  grade: "高一" | "高二" | "高三";
  subject: "物理" | "化学";
  className: string;
  parentContact?: string;
  createdAt: string;
};

export type OrgStudentInput = Omit<OrgStudent, "id" | "createdAt">;

export const ORG_STUDENTS_STORAGE_KEY = "lianhuiOrgStudents";

export const defaultOrgStudents: OrgStudent[] = [
  {
    id: "demo-zhang",
    studentName: "张同学",
    grade: "高二",
    subject: "物理",
    className: "物理A班",
    parentContact: "13800000000",
    createdAt: "2026-06-18"
  }
];

export function getOrgStudents(): OrgStudent[] {
  if (typeof window === "undefined") return defaultOrgStudents;

  try {
    const stored = localStorage.getItem(ORG_STUDENTS_STORAGE_KEY);
    if (!stored) return defaultOrgStudents;
    return normalizeOrgStudents(JSON.parse(stored));
  } catch {
    return defaultOrgStudents;
  }
}

export function saveOrgStudents(students: OrgStudent[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(ORG_STUDENTS_STORAGE_KEY, JSON.stringify(normalizeOrgStudents(students)));
}

export function normalizeOrgStudents(value: unknown): OrgStudent[] {
  if (!Array.isArray(value)) return defaultOrgStudents;

  const students = value
    .map((item) => normalizeOrgStudent(item))
    .filter((item): item is OrgStudent => Boolean(item));

  return students.length ? students : defaultOrgStudents;
}

export function createOrgStudent(input: OrgStudentInput): OrgStudent {
  return {
    id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    studentName: input.studentName.trim(),
    grade: input.grade,
    subject: input.subject,
    className: input.className.trim(),
    parentContact: input.parentContact?.trim() || "",
    createdAt: new Date().toISOString().slice(0, 10)
  };
}

function normalizeOrgStudent(value: unknown): OrgStudent | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Partial<OrgStudent>;
  const studentName = typeof record.studentName === "string" ? record.studentName.trim() : "";
  const className = typeof record.className === "string" ? record.className.trim() : "";

  if (!studentName || !className) return null;

  return {
    id: typeof record.id === "string" && record.id ? record.id : `${Date.now()}-${studentName}`,
    studentName,
    grade: record.grade === "高一" || record.grade === "高三" ? record.grade : "高二",
    subject: record.subject === "化学" ? "化学" : "物理",
    className,
    parentContact: typeof record.parentContact === "string" ? record.parentContact.trim() : "",
    createdAt: typeof record.createdAt === "string" && record.createdAt ? record.createdAt : new Date().toISOString().slice(0, 10)
  };
}
