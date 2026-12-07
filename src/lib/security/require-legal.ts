import { NextResponse } from "next/server";
import { hasAcceptedCurrentLegal } from "@/lib/legal/terms-acceptance.server";
import type { SessionData } from "@/lib/security/session";

export async function legalAcceptanceBlocked(session: SessionData | null): Promise<NextResponse | null> {
  if (!session) return null;
  if (await hasAcceptedCurrentLegal(session.sub)) return null;
  return NextResponse.json(
    { error: "ยอมรับข้อกำหนดและนโยบายความเป็นส่วนตัวก่อนใช้งาน", code: "legal_required" },
    { status: 403 },
  );
}