import { NextResponse } from "next/server";
import { verifyAccessCode } from "@/lib/auth/accessStore";
import { buildAuthCookie, createAuthToken } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = await verifyAccessCode({
      phone: String(body.phone || ""),
      studentName: String(body.studentName || ""),
      grade: String(body.grade || ""),
      code: String(body.code || "")
    });

    if (!result.success || !result.session) {
      return NextResponse.json(
        { success: false, message: result.message || "体验码验证失败。" },
        { status: 400 }
      );
    }

    const token = createAuthToken(result.session);
    const response = NextResponse.json({
      success: true,
      message: "验证通过，正在进入练会物化。",
      user: {
        phone: result.session.phone,
        studentName: result.session.studentName,
        grade: result.session.grade,
        organizationName: result.session.organizationName
      },
      remainingUses: result.remainingUses
    });

    response.headers.append("Set-Cookie", buildAuthCookie(token));
    return response;
  } catch (error) {
    console.error("[Auth] verify code failed:", error);
    return NextResponse.json(
      { success: false, message: "体验码验证暂时失败，请稍后再试。" },
      { status: 500 }
    );
  }
}
