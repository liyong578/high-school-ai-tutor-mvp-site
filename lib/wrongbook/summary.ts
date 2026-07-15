import type {
  DemoStudent,
  DemoWrongQuestion,
  WeeklyCount,
  WeeklySummary
} from "@/lib/wrongbook/types";

export function buildWeeklySummary(
  student: DemoStudent,
  questions: DemoWrongQuestion[]
): WeeklySummary {
  const physicsCount = questions.filter((item) => item.subject === "物理").length;
  const chemistryCount = questions.filter((item) => item.subject === "化学").length;
  const masteredCount = questions.filter((item) => item.masteryStatus === "已练会").length;
  const unresolvedCount = questions.length - masteredCount;
  const dueCount = questions.filter(
    (item) => item.masteryStatus !== "已练会" && item.nextReviewOrder <= 0
  ).length;
  const topMistakes = rankValues(questions.flatMap((item) => item.mistakeTypes)).slice(0, 3);
  const weakKnowledgePoints = rankValues(
    questions
      .filter((item) => item.masteryStatus !== "已练会")
      .map((item) => item.knowledgePoint)
  ).slice(0, 4);
  const priorityQuestions = [...questions]
    .filter((item) => item.masteryStatus !== "已练会")
    .sort((a, b) => b.priority - a.priority || a.nextReviewOrder - b.nextReviewOrder)
    .slice(0, 5);
  const primaryMistake = topMistakes[0]?.label || "条件提取";
  const primaryKnowledge = weakKnowledgePoints[0]?.label || "本周核心知识点";

  return {
    student,
    total: questions.length,
    physicsCount,
    chemistryCount,
    dueCount,
    masteredCount,
    unresolvedCount,
    masteryRate: questions.length ? Math.round((masteredCount / questions.length) * 100) : 0,
    topMistakes,
    weakKnowledgePoints,
    priorityQuestions,
    parentSummary: `${student.name}本周共整理 ${questions.length} 道物理化学错题，当前主要问题集中在“${primaryMistake}”，薄弱知识点以“${primaryKnowledge}”最突出。建议先完成本周重点重做题，不追求一次复习全部错题；完成后再通过同类题确认是否真正掌握。`,
    nextPlan: [
      `优先重做 ${priorityQuestions.slice(0, 3).map((item) => item.title).join("、") || "本周重点错题"}。`,
      `围绕“${primaryKnowledge}”完成基础、变式和易错辨析训练。`,
      "重做后写出原错误入口，避免只记住答案。",
      "已练会题在 7-14 天后抽查一次，防止短期记忆造成假掌握。"
    ]
  };
}

function rankValues(values: string[]): WeeklyCount[] {
  const counts = new Map<string, number>();

  values.forEach((value) => {
    if (!value) return;
    counts.set(value, (counts.get(value) || 0) + 1);
  });

  return Array.from(counts, ([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "zh-CN"));
}
