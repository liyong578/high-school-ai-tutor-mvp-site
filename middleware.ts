import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE_NAME, LEGACY_AUTH_COOKIE_NAME, PREVIOUS_AUTH_COOKIE_NAME, PROTECTED_API_PREFIXES, PROTECTED_PAGE_PATHS } from "@/lib/auth/constants";
import { verifyAuthToken } from "@/lib/auth/session";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const protectedPage = isProtectedPage(pathname);
  const protectedApi = PROTECTED_API_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  const session = verifyAuthToken(request.cookies.get(AUTH_COOKIE_NAME)?.value);
  const hasStaleCookie = Boolean(request.cookies.get(PREVIOUS_AUTH_COOKIE_NAME)?.value || request.cookies.get(LEGACY_AUTH_COOKIE_NAME)?.value);

  if (pathname === "/access") {
    if (session) {
      console.info("[Auth] middleware auth passed: access page already authorized");
      const url = request.nextUrl.clone();
      const next = url.searchParams.get("next");
      url.pathname = isSafeNextPath(next) ? next as string : "/analysis";
      url.search = "";
      return withStaleCookieRemoval(NextResponse.redirect(url));
    }

    console.info("[Auth] middleware access page allowed: no valid session");
    return withStaleCookieRemoval(NextResponse.next());
  }

  if (!protectedPage && !protectedApi) {
    return hasStaleCookie ? withStaleCookieRemoval(NextResponse.next()) : NextResponse.next();
  }

  if (session) {
    console.info("[Auth] middleware auth passed");
    return withStaleCookieRemoval(NextResponse.next());
  }

  console.info("[Auth] middleware auth failed reason: missing or invalid access token");

  if (protectedApi) {
    return withStaleCookieRemoval(NextResponse.json(
      { success: false, message: "请先填写手机号、学生信息和体验码，通过验证后再使用。", errorType: "auth_required" },
      { status: 401 }
    ));
  }

  const url = request.nextUrl.clone();
  url.pathname = "/access";
  url.searchParams.set("next", pathname);
  return withStaleCookieRemoval(NextResponse.redirect(url));
}

function isProtectedPage(pathname: string) {
  return PROTECTED_PAGE_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

function isSafeNextPath(next: string | null) {
  return Boolean(next && next.startsWith("/") && !next.startsWith("//") && next !== "/access");
}

function withStaleCookieRemoval(response: NextResponse) {
  for (const name of [PREVIOUS_AUTH_COOKIE_NAME, LEGACY_AUTH_COOKIE_NAME]) {
    response.cookies.set(name, "", {
      httpOnly: true,
      maxAge: 0,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production"
    });
  }

  return response;
}

export const config = {
  matcher: [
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
