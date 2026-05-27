import { NextResponse } from "next/server";
import { runDiagnosis } from "@/lib/agents/orchestrator";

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

    const rawMessage = error instanceof Error ? error.message : "错题诊断失败，请稍后重试";
    const isConfigError = rawMessage.startsWith("缺少 ");

    return NextResponse.json(
      {
        success: false,
        message: isConfigError ? rawMessage : "错题诊断暂时没有成功，请稍后重试，或先切换为 Mock 模式体验。"
      },
      { status: 400 }
    );
  }
}
