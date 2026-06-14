export type Subject = "physics" | "chemistry";
export type Grade = "高一" | "高二" | "高三";

export type DiagnosisInput = {
  subject: Subject;
  grade?: Grade;
  chapter?: string;
  question: string;
  studentAnswer?: string;
  stuckPoint?: string;
  diagramDescription?: string;
  diagramUnderstanding?: string;
  isDiagramQuestion?: boolean;
};

export type ChoiceJudgement = "correct" | "incorrect" | "unknown";

export type ChoiceAnswer = {
  questionType?: "single_choice" | "multiple_choice" | "unknown";
  stemRequirement?: "选择正确项" | "选择不正确项" | "选择错误项" | "其他";
  finalAnswer?: string;
  optionJudgements?: {
    A: { judgement: ChoiceJudgement; reason: string };
    B: { judgement: ChoiceJudgement; reason: string };
    C: { judgement: ChoiceJudgement; reason: string };
    D: { judgement: ChoiceJudgement; reason: string };
  };
  commonMistake?: string;
  consistencyWarning?: string;
  correctOption: "A" | "B" | "C" | "D" | "不确定";
  correctContent: string;
  reason: string;
  optionAnalysis: {
    A: string;
    B: string;
    C: string;
    D: string;
  };
  commonTrap: string;
};

export type PracticeQuestion = {
  id: string;
  level: "basic" | "similar" | "trap";
  title: "基础巩固题" | "同难度变式题" | "易错陷阱题" | string;
  purpose: string;
  question: string;
  difficulty?: string;
  expectedAnswer: string;
  solution: string;
  hintLevel1: string;
  hintLevel2: string;
  commonTrap: string;
  relatedMistakeTag: string;
  type?: string;
  hint?: string;
  answer?: string;
  explanation?: string;
};

export type PracticeSummary = {
  completedCount: number;
  correctCount: number;
  remainingMistakeTags: string[];
  nextRecommendation: string;
};

export type StudyReport = {
  grade?: Grade;
  diagramDescription?: string;
  diagramUnderstanding?: string;
  isDiagramQuestion?: boolean;
  questionImagePreview?: string;
  diagramImagePreview?: string;
  topicCard: {
    subject: "物理" | "化学";
    chapter: string;
    knowledgePoints: string[];
    difficulty: string;
  };
  choiceAnswer?: ChoiceAnswer | null;
  conceptCard: {
    oneSentence: string;
    lifeAnalogy: string;
    formulaMeaning: string;
    commonMistakes: string[];
    examFocus: string;
  };
  solutionSteps: Array<{
    name: string;
    content: string;
  }>;
  errorDiagnosis: {
    tags: string[];
    reason: string;
    correctUnderstanding: string;
    fixMethod: string;
  };
  practiceQuestions: PracticeQuestion[];
  practiceSummary?: PracticeSummary;
  reviewAdvice: {
    weakPoint: string;
    nextStep: string;
    trainingDirection: string;
    parentSummary?: string;
  };
};
