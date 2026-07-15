import { createHmac, timingSafeEqual } from "crypto";
import { AUTH_COOKIE_NAME, LEGACY_AUTH_COOKIE_NAME, PREVIOUS_AUTH_COOKIE_NAME, SESSION_MAX_AGE_SECONDS } from "@/lib/auth/constants";
import type { AuthSession } from "@/lib/auth/types";

export function createAuthToken(session: AuthSession) {
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  const signature = sign(payload);
  return `${payload}.${signature}`;
}

export function verifyAuthToken(token?: string | null): AuthSession | null {
  if (!token) return null;

  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;

  const expected = sign(payload);
  if (!safeEqual(signature, expected)) return null;

  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as AuthSession;
    if (!session.phone || !session.code || !session.studentName) return null;
    if (isSessionExpired(session)) return null;
    return session;
  } catch {
    return null;
  }
}

export function getAuthSessionFromRequest(request: Request) {
  const cookieHeader = request.headers.get("cookie") || "";
  const token = readCookie(cookieHeader, AUTH_COOKIE_NAME);
  return verifyAuthToken(token);
}

export function buildAuthCookie(token: string) {
  const secure = process.env.NODE_ENV === "production";
  const parts = [
    `${AUTH_COOKIE_NAME}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`
  ];

  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function buildStaleAuthCookieRemovals() {
  const secure = process.env.NODE_ENV === "production";
  return [PREVIOUS_AUTH_COOKIE_NAME, LEGACY_AUTH_COOKIE_NAME].map((name) => {
    const parts = [
      `${name}=`,
      "Path=/",
      "HttpOnly",
      "SameSite=Lax",
      "Max-Age=0"
    ];

    if (secure) parts.push("Secure");
    return parts.join("; ");
  });
}

function readCookie(cookieHeader: string, name: string) {
  return cookieHeader
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

function isSessionExpired(session: AuthSession) {
  const issuedAt = Number(session.issuedAt || 0);
  if (!Number.isFinite(issuedAt) || issuedAt <= 0) return true;
  return Date.now() - issuedAt > SESSION_MAX_AGE_SECONDS * 1000;
}

function sign(payload: string) {
  return createHmac("sha256", getAuthSecret()).update(payload).digest("base64url");
}

function getAuthSecret() {
  return process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "lianhui-mvp-dev-secret-change-me";
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
