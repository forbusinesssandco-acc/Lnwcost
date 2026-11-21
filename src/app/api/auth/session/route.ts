import { NextResponse } from "next/server";
import { guardRequest, logDone } from "@/lib/security/guard";
import { readSession } from "@/lib/security/session";

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const session = await readSession();
  logDone(guard.requestId, "/api/auth/session", 200);
  return NextResponse.json({
    configured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.SESSION_SECRET),
    user: session ? { sub: session.sub, email: session.email, name: session.name } : null,
  });
}
