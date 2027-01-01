import { NextResponse } from "next/server";
import { guardRequest, logDone } from "@/lib/security/guard";
import { bumpSessionEpoch } from "@/lib/db/users";
import {
  clearSession,
  forgetAccount,
  readSession,
} from "@/lib/security/session";

export async function POST(request: Request) {
  const guard = guardRequest(request, "auth", true);
  if (guard.blocked) return guard.blocked;
  const session = await readSession();
  if (session?.sub) {
    await bumpSessionEpoch(session.sub);
    await forgetAccount(session.sub);
  }
  await clearSession();
  logDone(guard.requestId, "/api/auth/logout", 200);
  return NextResponse.json({ ok: true });
}
