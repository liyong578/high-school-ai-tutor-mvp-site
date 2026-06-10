import { NextResponse } from "next/server";
import { getAuthSessionFromRequest } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const session = getAuthSessionFromRequest(request);

  return NextResponse.json({
    success: true,
    authorized: Boolean(session)
  });
}
