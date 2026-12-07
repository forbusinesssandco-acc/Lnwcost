import { NextResponse } from "next/server";
import { hasAcceptedCurrentLegal } from "@/lib/legal/terms-acceptance.server";
import { logDone } from "@/lib/security/guard";
import { requireSession, type SessionData } from "@/lib/security/session";

export async function legalAcceptanceBlocked(session: SessionData | null): Promise<NextResponse | null> {
  if (!session) return null;
  if (await hasAcceptedCurrentLegal(session.sub)) return null;
  return NextResponse.json(
    { error: "ยอมรับข้อกำหนดและนโยบายความเป็นส่วนตัวก่อนใช้งาน", code: "legal_required" },
    { status: 403 },
  );
}

/** Session + current legal terms (exempt `/api/user/terms` and `/api/auth/session`). */
export async function requireSessionForApp(
  requestId: string,
  route: string,
  unauthorizedMessage = "เข้าสู่ระบบก่อน",
): Promise<SessionData | NextResponse> {
  const session = await requireSession();
  if (!session) {
    logDone(requestId, route, 401);
    return NextResponse.json({ error: unauthorizedMessage }, { status: 401 });
  }
  const legalBlocked = await legalAcceptanceBlocked(session);
  if (legalBlocked) {
    logDone(requestId, route, 403);
    return legalBlocked;
  }
  return session;
}