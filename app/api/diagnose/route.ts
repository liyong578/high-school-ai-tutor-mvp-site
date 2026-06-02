import { NextResponse } from "next/server";
import { runDiagnosis } from "@/lib/agents/orchestrator";
import { FetchWithRetryError } from "@/lib/utils/fetchWithRetry";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const report = await runDiagnosis({
      subject: body.subject,
      chapter: body.chapter,
      question: body.question,
      studentAnswer: body.studentAnswer,
      stuckPoint: body.stuckPoint
    });

    return NextResponse.json({ success: true, report });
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
