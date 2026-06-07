import { NextResponse } from "next/server";
import { assertCanUseDiagnosis, recordSuccessfulDiagnosis } from "@/lib/auth/accessStore";
import { getAuthSessionFromRequest } from "@/lib/auth/session";
import { runDiagnosis } from "@/lib/agents/orchestrator";
import { FetchWithRetryError } from "@/lib/utils/fetchWithRetry";
import type { Grade } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const startedAt = Date.now();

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
    const modelStartedAt = Date.now();
    const report = await runDiagnosis({
      subject: body.subject,
      grade,
      chapter: body.chapter,
      question: body.question,
      studentAnswer: body.studentAnswer,
      stuckPoint: body.stuckPoint
    });
    const diagnoseModelCallMs = Date.now() - modelStartedAt;
    const lightweightReport = { ...report, grade: report.grade || grade, practiceQuestions: [] };

    await recordSuccessfulDiagnosis(session, {
      subject: body.subject,
      question: body.question,
      report: lightweightReport
    });

    const diagnoseTotalMs = Date.now() - startedAt;
    console.info("[Diagnose API] grade:", grade);
    console.info("[Diagnose API] diagnoseModelCallMs:", diagnoseModelCallMs);
    console.info("[Diagnose API] diagnoseTotalMs:", diagnoseTotalMs);
    console.info("[Diagnose API] outputLength:", JSON.stringify(lightweightReport).length);
    console.info("[Diagnose API] practiceQuestionsGenerated=false");

    return NextResponse.json({ success: true, report: lightweightReport });
  } catch (error) {
    console.error("[Diagnose API] error:", error);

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

function classifyDiagnoseError(error: unknown) {
  if (error instanceof FetchWithRetryError) {
    const retryAttempted = error.attempts.some((attempt) => attempt.attempt > 1);

    if (error.errorType === "network_fetch_failed") {
      return {
        message: "AI服务连接波动，请稍后重试，或先手动输入题目文字。",
        errorType: "network_fetch_failed",
        retryAttempted
      };
    }

    if (error.errorType === "timeout_error") {
      return {
        message: "AI服务响应较慢，请稍后重试。",
        errorType: "timeout_error",
        retryAttempted
      };
    }

    if (error.status === 404) {
      return {
        message: "请检查 BESTOPENAPI_BASE_URL。",
        errorType: "invalid_base_url",
        retryAttempted
      };
    }

    if (error.errorType === "auth_error") {
      return {
        message: "API Key 或模型权限异常。",
        errorType: "auth_error",
        retryAttempted
      };
    }
  }

  const rawMessage = error instanceof Error ? error.message : "错题诊断失败，请稍后重试";
  const isConfigError = rawMessage.startsWith("缺少 ");
  const networkError = /fetch failed|network|dns|tls|certificate|connection|econn|enotfound|etimedout/i.test(rawMessage);
  const timeoutError = /timeout|aborted/i.test(rawMessage);

  if (networkError) {
    return {
      message: "AI服务连接波动，请稍后重试，或先手动输入题目文字。",
      errorType: "network_fetch_failed",
      retryAttempted: false
    };
  }

  if (timeoutError) {
    return {
      message: "AI服务响应较慢，请稍后重试。",
      errorType: "timeout_error",
      retryAttempted: false
    };
  }

  return {
    message: isConfigError ? rawMessage : rawMessage || "错题诊断暂时没有成功，请稍后重试，或先切换为 Mock 模式体验。",
    errorType: isConfigError ? "missing_env" : "unknown_error",
    retryAttempted: false
  };
}
