import { NextResponse } from "next/server";
import { guardRequest, logDone } from "@/lib/security/guard";
import { clearSession } from "@/lib/security/session";

export async function POST(request: Request) {
  const guard = guardRequest(request, "auth", true);
  if (guard.blocked) return guard.blocked;
  await clearSession();
  logDone(guard.requestId, "/api/auth/logout", 200);
  return NextResponse.json({ ok: true });
}
