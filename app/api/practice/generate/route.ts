import { NextResponse } from "next/server";
import { getAuthSessionFromRequest } from "@/lib/auth/session";
import { classifyPracticeGenerateError, generatePracticeQuestions } from "@/lib/practice/generatePractice";
import type { Grade, Subject } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const startedAt = Date.now();
  const session = getAuthSessionFromRequest(request);

  if (!session) {
    return NextResponse.json(
      { success: false, message: "请先填写手机号、学生信息和体验码，通过验证后再使用同类题陪练。", errorType: "auth_required" },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const subject = normalizeSubject(body.subject);
    const grade = normalizeGrade(body.grade);
    const diagramDescription = safeString(body.diagramDescription);
    const result = await generatePracticeQuestions({
      originalQuestion: mergeQuestionWithDiagramDescription(safeString(body.originalQuestion), diagramDescription),
      subject,
      grade,
      chapter: safeString(body.chapter),
      knowledgePoint: safeString(body.knowledgePoint),
      difficulty: safeString(body.difficulty),
      mistakeTags: Array.isArray(body.mistakeTags) ? body.mistakeTags.map(String).filter(Boolean) : [],
      mistakeReason: safeString(body.mistakeReason),
      correctAnswer: safeString(body.correctAnswer),
      reportSummary: safeString(body.reportSummary),
      diagramDescription
    });

    const totalMs = Date.now() - startedAt;
    console.info("[Practice Generate API] grade:", grade);
    console.info("[Practice Generate API] diagramDescriptionLength:", diagramDescription.length);
    console.info("[Practice Generate API] practiceModelCallMs:", result.modelCallMs);
    console.info("[Practice Generate API] practiceTotalMs:", totalMs);
    console.info("[Practice Generate API] model:", result.model);
    console.info("[Practice Generate API] questionCount:", result.questions.length);

    return NextResponse.json({
      success: true,
      practiceQuestions: result.questions,
      durationMs: totalMs
    });
  } catch (error) {
    const totalMs = Date.now() - startedAt;
    console.error("[Practice Generate API] error:", error);
    console.info("[Practice Generate API] practiceTotalMs:", totalMs);

    return NextResponse.json(
      { success: false, message: classifyPracticeGenerateError(error) },
      { status: 400 }
    );
  }
}

function normalizeSubject(value: unknown): Subject {
  return value === "chemistry" || value === "化学" ? "chemistry" : "physics";
}

function normalizeGrade(value: unknown): Grade {
  return value === "高一" || value === "高三" ? value : "高二";
}

function safeString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function mergeQuestionWithDiagramDescription(question: string, diagramDescription: string) {
  if (!diagramDescription) return question;
  if (question.includes(diagramDescription)) return question;

  return `${question}\n\n图形信息：\n${diagramDescription}`;
}
