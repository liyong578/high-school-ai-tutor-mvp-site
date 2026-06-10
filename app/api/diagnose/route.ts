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
        message: "诊断服务连接有点波动，请稍后重新提交一次。",
        errorType: "network_fetch_failed",
        retryAttempted
      };
    }

    if (error.errorType === "timeout_error") {
      return {
        message: "诊断报告生成较慢，请稍后重新提交一次。",
        errorType: "timeout_error",
        retryAttempted
      };
    }

    if (error.status === 404) {
      return {
        message: "诊断服务暂时不可用，请稍后再试。",
        errorType: "invalid_base_url",
        retryAttempted
      };
    }

    if (error.errorType === "auth_error") {
      return {
        message: "诊断服务暂时不可用，请联系老师或管理员处理。",
        errorType: "auth_error",
        retryAttempted
      };
    }
  }

  const rawMessage = error instanceof Error ? error.message : "错题诊断失败，请稍后重试";
  const isConfigError = rawMessage.startsWith("缺少 ");
  const networkError = /fetch failed|network|dns|tls|certificate|connection|econn|enotfound|etimedout/i.test(rawMessage);
  const timeoutError = /timeout|aborted/i.test(rawMessage);
  const formatError = /json|格式|解析|parse|整理/i.test(rawMessage);
  const technicalError = /bestopenapi|openai|api\b|vercel|base_url|model|key|上游|provider|authorization|bearer/i.test(rawMessage);

  if (networkError) {
    return {
      message: "诊断服务连接有点波动，请稍后重新提交一次。",
      errorType: "network_fetch_failed",
      retryAttempted: false
    };
  }

  if (timeoutError) {
    return {
      message: "诊断报告生成较慢，请稍后重新提交一次。",
      errorType: "timeout_error",
      retryAttempted: false
    };
  }

  if (formatError) {
    return {
      message: "报告内容没有整理完整，请重新提交一次。",
      errorType: "report_format_error",
      retryAttempted: false
    };
  }

  if (isConfigError || technicalError) {
    return {
      message: isConfigError ? "诊断服务暂时不可用，请联系老师或管理员处理。" : "诊断服务暂时不稳定，请稍后重新提交一次。",
      errorType: isConfigError ? "missing_env" : "upstream_error",
      retryAttempted: false
    };
  }

  return {
    message: rawMessage || "错题诊断暂时没有成功，请稍后重新提交一次。",
    errorType: "unknown_error",
    retryAttempted: false
  };
}
