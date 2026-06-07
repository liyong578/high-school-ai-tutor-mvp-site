import { NextResponse } from "next/server";
import { verifyAccessCode } from "@/lib/auth/accessStore";
import { buildAuthCookie, buildLegacyAuthCookieRemoval, createAuthToken } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = await verifyAccessCode({
      phone: String(body.phone || ""),
      studentName: String(body.studentName || ""),
      grade: String(body.grade || ""),
      code: String(body.code || ""),
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent") || ""
    });

    if (!result.success) {
      console.info("[Auth] verify-code failed");
      return NextResponse.json(
        { success: false, message: result.message || "体验码验证失败。" },
        { status: 400 }
      );
    }

    if (!("session" in result) || !result.session) {
      console.info("[Auth] verify-code failed: missing session after success");
      return NextResponse.json(
        { success: false, message: "授权会话创建失败" },
        { status: 500 }
      );
    }

    const session = result.session;
    const token = createAuthToken(session);
    const response = NextResponse.json({
      success: true,
      message: "验证通过，正在进入练会物化。",
      user: {
        studentName: session.studentName,
        grade: session.grade,
        organizationName: session.organizationName
      },
      remainingUses: "remainingUses" in result ? result.remainingUses : undefined
    });

    response.headers.append("Set-Cookie", buildAuthCookie(token));
    response.headers.append("Set-Cookie", buildLegacyAuthCookieRemoval());
    console.info("[Auth] verify-code success");
    console.info("[Auth] cookie set success");
    return response;
  } catch (error) {
    console.error("[Auth] verify code failed:", error);
    const message = error instanceof Error && error.message.includes("SUPABASE")
      ? "体验码数据库未配置，请联系管理员检查 SUPABASE_URL 和 SUPABASE_SERVICE_ROLE_KEY。"
      : "体验码验证暂时失败，请稍后再试。";

    return NextResponse.json(
      { success: false, message },
      { status: 500 }
    );
  }
}

function getClientIp(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) return forwardedFor.split(",")[0]?.trim() || "";
  return request.headers.get("x-real-ip") || "";
}
