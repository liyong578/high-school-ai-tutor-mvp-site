import { createHmac, timingSafeEqual } from "crypto";
import type { AuthSession } from "@/lib/auth/types";

export const AUTH_COOKIE_NAME = "lh_access_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14;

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
  return `${AUTH_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=${SESSION_MAX_AGE_SECONDS}`;
}

function readCookie(cookieHeader: string, name: string) {
  return cookieHeader
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${name}=`))
    ?.slice(name.length + 1);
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
