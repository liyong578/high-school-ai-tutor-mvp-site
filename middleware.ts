import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE_NAME, LEGACY_AUTH_COOKIE_NAME, PREVIOUS_AUTH_COOKIE_NAME, PROTECTED_API_PREFIXES, PROTECTED_PAGE_PATHS, SESSION_MAX_AGE_SECONDS } from "@/lib/auth/constants";

type MiddlewareSession = {
  phone?: string;
  code?: string;
  studentName?: string;
  issuedAt?: number;
};

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const protectedPage = isProtectedPage(pathname);
  const protectedApi = PROTECTED_API_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  const session = readMiddlewareSession(request.cookies.get(AUTH_COOKIE_NAME)?.value);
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

function readMiddlewareSession(token?: string | null) {
  if (!token) return null;

  const [payload] = token.split(".");
  if (!payload) return null;

  try {
    const session = JSON.parse(base64UrlDecode(payload)) as MiddlewareSession;
    if (!session.phone || !session.code || !session.studentName) return null;
    if (isSessionExpired(session)) return null;
    return session;
  } catch {
    return null;
  }
}

function base64UrlDecode(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  return atob(padded);
}

function isSessionExpired(session: MiddlewareSession) {
  const issuedAt = Number(session.issuedAt || 0);
  if (!Number.isFinite(issuedAt) || issuedAt <= 0) return true;
  return Date.now() - issuedAt > SESSION_MAX_AGE_SECONDS * 1000;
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
