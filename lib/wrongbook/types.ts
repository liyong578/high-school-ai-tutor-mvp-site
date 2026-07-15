export type WrongBookGrade = "高一" | "高二" | "高三";
export type WrongBookSubject = "物理" | "化学";
export type MasteryStatus = "未掌握" | "待复习" | "已练会";
export type QuestionVisual = "force" | "circuit" | "curve" | "apparatus" | "reaction" | "particle";

export type DemoStudent = {
  id: string;
  name: string;
  grade: WrongBookGrade;
  className: string;
  focus: string;
};

export type DemoWrongQuestion = {
  id: string;
  studentId: string;
  grade: WrongBookGrade;
  subject: WrongBookSubject;
  title: string;
  excerpt: string;
  knowledgePoint: string;
  mistakeTypes: string[];
  masteryStatus: MasteryStatus;
  nextReviewLabel: string;
  nextReviewOrder: number;
  createdAt: string;
  priority: number;
  visual: QuestionVisual;
  diagnosis: string;
  correction: string;
};

export type WrongBookFilters = {
  subject: "全部" | WrongBookSubject;
  status: "全部" | MasteryStatus;
  knowledgePoint: "全部" | string;
};

export type WeeklyCount = {
  label: string;
  count: number;
};

export type WeeklySummary = {
  student: DemoStudent;
  total: number;
  physicsCount: number;
  chemistryCount: number;
  dueCount: number;
  masteredCount: number;
  unresolvedCount: number;
  masteryRate: number;
  topMistakes: WeeklyCount[];
  weakKnowledgePoints: WeeklyCount[];
  priorityQuestions: DemoWrongQuestion[];
  parentSummary: string;
  nextPlan: string[];
};

export interface WrongBookRepository {
  getStudents(): DemoStudent[];
  getQuestions(studentId: string): DemoWrongQuestion[];
  updateMasteryStatus(
    questions: DemoWrongQuestion[],
    questionId: string,
    status: MasteryStatus
  ): DemoWrongQuestion[];
}
