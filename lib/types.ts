export type Subject = "physics" | "chemistry";

export type DiagnosisInput = {
  subject: Subject;
  chapter?: string;
  question: string;
  studentAnswer?: string;
  stuckPoint?: string;
};

export type ChoiceAnswer = {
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

export type StudyReport = {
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
  practiceQuestions: Array<{
    type?: "基础巩固题" | "变式训练题" | "易错陷阱题" | string;
    question: string;
    hint: string;
    answer: string;
    commonTrap: string;
  }>;
  reviewAdvice: {
    weakPoint: string;
    nextStep: string;
    trainingDirection: string;
    parentSummary?: string;
  };
};
