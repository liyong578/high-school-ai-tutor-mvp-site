import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE_NAME, PROTECTED_API_PREFIXES, PROTECTED_PAGE_PATHS } from "@/lib/auth/constants";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const protectedPage = isProtectedPage(pathname);
  const protectedApi = PROTECTED_API_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  const hasSessionCookie = Boolean(request.cookies.get(AUTH_COOKIE_NAME)?.value);

  if (pathname === "/access") {
    if (hasSessionCookie) {
      console.info("[Auth] middleware auth passed: access page already authorized");
      const url = request.nextUrl.clone();
      const next = url.searchParams.get("next");
      url.pathname = isSafeNextPath(next) ? next as string : "/analysis";
      url.search = "";
      return NextResponse.redirect(url);
    }

    console.info("[Auth] middleware access page allowed: no session");
    return NextResponse.next();
  }

  if (!protectedPage && !protectedApi) {
    return NextResponse.next();
  }

  if (hasSessionCookie) {
    console.info("[Auth] middleware auth passed");
    return NextResponse.next();
  }

  console.info("[Auth] middleware auth failed reason: missing access cookie");

  if (protectedApi) {
    return NextResponse.json(
      { success: false, message: "请先填写手机号、学生信息和体验码，通过验证后再使用。", errorType: "auth_required" },
      { status: 401 }
    );
  }

  const url = request.nextUrl.clone();
  url.pathname = "/access";
  url.searchParams.set("next", pathname === "/" ? "/analysis" : pathname);
  return NextResponse.redirect(url);
}

function isProtectedPage(pathname: string) {
  return PROTECTED_PAGE_PATHS.some((path) => {
    if (path === "/") return pathname === "/";
    return pathname === path || pathname.startsWith(`${path}/`);
  });
}

function isSafeNextPath(next: string | null) {
  return Boolean(next && next.startsWith("/") && !next.startsWith("//") && next !== "/access");
}

export const config = {
  matcher: [
    "/",
    "/access",
    "/analysis/:path*",
    "/physics/:path*",
    "/chemistry/:path*",
    "/report/:path*",
    "/api/ocr/:path*",
    "/api/diagnose/:path*",
    "/api/practice/check/:path*",
    "/api/practice/generate/:path*"
  ]
};
