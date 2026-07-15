import { NextResponse } from "next/server";
import { assertCanUseDiagnosis, recordSuccessfulDiagnosis } from "@/lib/auth/accessStore";
import { getAuthSessionFromRequest } from "@/lib/auth/session";
import { runDiagnosis } from "@/lib/agents/orchestrator";
import { FetchWithRetryError } from "@/lib/utils/fetchWithRetry";
import type { Grade } from "@/lib/types";

export const runtime = "nodejs";

const STUDENT_AI_BUSY_MESSAGE = "AI 服务繁忙，请稍后重试。";

export async function POST(request: Request) {
  const startedAt = Date.now();
  const requestId = createRequestId();
  console.info("[Diagnose Performance] requestId:", requestId);

  try {
    const session = getAuthSessionFromRequest(request);
    if (!session) {
      return NextResponse.json(
        { success: false, message: "请先填写手机号、学生信息和体验码，通过验证后再生成诊断报告。", errorType: "auth_required" },
        { status: 401 }
      );
    }

    const usageCheck = await assertCanUseDiagnosis(session);
    if (!usageCheck.success) {
      return NextResponse.json(
        { success: false, message: usageCheck.message, errorType: "usage_limited" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const grade = normalizeGrade(body.grade);
    const isDiagramQuestion = body.isDiagramQuestion === true || body.isDiagramQuestion === "true";
    const diagramUnderstanding = safeString(body.diagramUnderstanding) || safeString(body.diagramDescription);
    const modelStartedAt = Date.now();
    const report = await runDiagnosis({
      subject: body.subject,
      grade,
      chapter: body.chapter,
      question: mergeQuestionWithDiagramDescription(body.question, diagramUnderstanding, isDiagramQuestion),
      studentAnswer: body.studentAnswer,
      stuckPoint: body.stuckPoint,
      diagramDescription: diagramUnderstanding,
      diagramUnderstanding,
      isDiagramQuestion
    });
    const diagnoseModelCallMs = Date.now() - modelStartedAt;
    console.info("[Diagnose Performance] diagnosisCallMs:", diagnoseModelCallMs);
    const lightweightReport = {
      ...report,
      grade: report.grade || grade,
      diagramDescription: report.diagramDescription || diagramUnderstanding,
      diagramUnderstanding: report.diagramUnderstanding || diagramUnderstanding,
      isDiagramQuestion,
      practiceQuestions: []
    };

    const usageRecordStartedAt = Date.now();
    await recordSuccessfulDiagnosis(session, {
      subject: body.subject,
      question: body.question,
      report: lightweightReport
    });
    const usageRecordMs = Date.now() - usageRecordStartedAt;

    const diagnoseTotalMs = Date.now() - startedAt;
    console.info("[Diagnose API] grade:", grade);
    console.info("[Diagnose API] isDiagramQuestion:", isDiagramQuestion);
    console.info("[Diagnose API] diagramUnderstandingLength:", diagramUnderstanding.length);
    console.info("[Diagnose API] diagnoseModelCallMs:", diagnoseModelCallMs);
    console.info("[Diagnose API] diagnoseTotalMs:", diagnoseTotalMs);
    console.info("[Diagnose Performance] requestId:", requestId);
    console.info("[Diagnose Performance] usageRecordMs:", usageRecordMs);
    console.info("[Diagnose Performance] requestTotalMs:", diagnoseTotalMs);
    console.info("[Diagnose API] outputLength:", JSON.stringify(lightweightReport).length);
    console.info("[Diagnose API] practiceQuestionsGenerated=false");

    return NextResponse.json({ success: true, report: lightweightReport });
  } catch (error) {
    console.error("[Diagnose API] error:", error);
    console.info("[Diagnose Performance] requestId:", requestId);
    console.info("[Diagnose Performance] requestTotalMs:", Date.now() - startedAt);

    const classified = classifyDiagnoseError(error);

    return NextResponse.json(
      {
        success: false,
        message: classified.message,
        errorType: classified.errorType,
        retryAttempted: classified.retryAttempted
      },
      { status: 400 }
    );
  }
}

function normalizeGrade(value: unknown): Grade {
  return value === "高一" || value === "高三" ? value : "高二";
}

function safeString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function mergeQuestionWithDiagramDescription(question: unknown, diagramUnderstanding: string, isDiagramQuestion: boolean) {
  const text = safeString(question);
  if (!isDiagramQuestion || !diagramUnderstanding) return text;
  if (text.includes(diagramUnderstanding)) return text;

  return `${text}\n\n是否图形题：是\n图形信息理解：\n${diagramUnderstanding}`;
}

function classifyDiagnoseError(error: unknown) {
  if (error instanceof FetchWithRetryError) {
    const retryAttempted = error.attempts.some((attempt) => attempt.attempt > 1);

    return {
      message: STUDENT_AI_BUSY_MESSAGE,
      errorType: "ai_service_busy",
      retryAttempted
    };
  }

  const rawMessage = error instanceof Error ? error.message : "";
  const isConfigError = rawMessage.startsWith("缺少 ");
  const formatError = /json|格式|解析|parse|整理|DIAGNOSE_RESPONSE_JSON_ERROR|DIAGNOSE_EMPTY_CONTENT|DIAGNOSE_REPORT_FORMAT_ERROR/i.test(rawMessage);
  const technicalError = /bestopenapi|openai|deepseek|newapi|api\b|vercel|base_url|model|key|上游|provider|authorization|bearer|fallback|503|502|504|DIAGNOSE_/i.test(rawMessage);

  if (isConfigError || formatError || technicalError || rawMessage) {
    return {
      message: STUDENT_AI_BUSY_MESSAGE,
      errorType: isConfigError ? "service_unavailable" : "ai_service_busy",
      retryAttempted: false
    };
  }

  return {
    message: STUDENT_AI_BUSY_MESSAGE,
    errorType: "ai_service_busy",
    retryAttempted: false
  };
}

function createRequestId() {
  return `diagnose-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
