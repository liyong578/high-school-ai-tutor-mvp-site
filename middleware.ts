import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/lib/auth/session";

const PROTECTED_PAGE_PREFIXES = ["/analysis", "/physics", "/chemistry", "/report"];
const PROTECTED_API_PREFIXES = ["/api/ocr", "/api/diagnose", "/api/practice/check"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const protectedPage = PROTECTED_PAGE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  const protectedApi = PROTECTED_API_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

  if (!protectedPage && !protectedApi) {
    return NextResponse.next();
  }

  const hasSessionCookie = Boolean(request.cookies.get(AUTH_COOKIE_NAME)?.value);
  if (hasSessionCookie) {
    return NextResponse.next();
  }

  if (protectedApi) {
    return NextResponse.json(
      { success: false, message: "请先填写手机号、学生信息和体验码，通过验证后再使用。", errorType: "auth_required" },
      { status: 401 }
    );
  }

  const url = request.nextUrl.clone();
  url.pathname = "/access";
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/analysis/:path*", "/physics/:path*", "/chemistry/:path*", "/report/:path*", "/api/ocr/:path*", "/api/diagnose/:path*", "/api/practice/check/:path*"]
};
