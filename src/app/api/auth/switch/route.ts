import { NextResponse } from "next/server";
import { guardRequest, logDone } from "@/lib/security/guard";
import { readAccounts, refreshAccessToken, rememberSession, writeSession } from "@/lib/security/session";

export async function POST(request: Request) {
  const guard = guardRequest(request, "auth", true);
  if (guard.blocked) return guard.blocked;
  const body = (await request.json().catch(() => null)) as { sub?: string } | null;
  const sub = body?.sub?.trim() ?? "";
  const account = (await readAccounts()).find((item) => item.sub === sub);
  if (!account) {
    logDone(guard.requestId, "/api/auth/switch", 404);
    return NextResponse.json({ error: "ไม่พบบัญชีนี้ เข้าสู่ระบบใหม่" }, { status: 404 });
  }
  try {
    const refreshed = await refreshAccessToken(account.refreshToken);
    const session = {
      sub: account.sub,
      email: account.email,
      name: account.name,
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.refreshToken,
      expiresAt: refreshed.expiresAt,
    };
    await writeSession(session);
    await rememberSession(session);
    logDone(guard.requestId, "/api/auth/switch", 200);
    return NextResponse.json({ ok: true });
  } catch {
    logDone(guard.requestId, "/api/auth/switch", 401);
    return NextResponse.json({ error: "บัญชีนี้หมดอายุ เข้าสู่ระบบใหม่" }, { status: 401 });
  }
}
