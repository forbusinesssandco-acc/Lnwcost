import { NextResponse } from "next/server";
import { z } from "zod";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { readDestTabs } from "@/lib/import/supplier-sheet-append";
import { sheetsFailure } from "@/lib/sheets/messages";

const bodySchema = z.object({
  spreadsheetId: z.string().min(8).max(120),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/import/dest-tabs";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนนำเข้า",
  );
  if (session instanceof NextResponse) return session;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  const spreadsheetId = parsed.success ? parseSpreadsheetId(parsed.data.spreadsheetId) : "";
  if (!spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ส่งรหัสชีตไม่ถูกต้อง" }, { status: 400 });
  }
  try {
    const data = await readDestTabs(session.accessToken, spreadsheetId);
    logDone(guard.requestId, route, 200);
    return NextResponse.json(data);
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error || "อ่านแท็บชีตไม่สำเร็จ" }, { status: failure.status });
  }
}
