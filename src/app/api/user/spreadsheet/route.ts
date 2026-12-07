import { NextResponse } from "next/server";
import { z } from "zod";
import { isDbConfigured } from "@/lib/db/client";
import { setUserSpreadsheetId } from "@/lib/db/users";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { parseSpreadsheetId } from "@/lib/sheets/ids";

const bodySchema = z.object({
  spreadsheetId: z.string().max(500),
});

export async function PUT(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/user/spreadsheet";
  if (!isDbConfigured()) {
    logDone(guard.requestId, route, 503);
    return NextResponse.json(
      { error: "ยังไม่ตั้ง DATABASE_URL สำหรับเก็บชีต" },
      { status: 503 },
    );
  }
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบก่อนบันทึกชีต",
  );
  if (session instanceof NextResponse) return session;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ส่งรหัสชีตไม่ถูกต้อง" }, { status: 400 });
  }
  const spreadsheetId = parsed.data.spreadsheetId.trim()
    ? parseSpreadsheetId(parsed.data.spreadsheetId)
    : "";
  if (parsed.data.spreadsheetId.trim() && !spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "รหัสชีตไม่ถูกต้อง" }, { status: 400 });
  }
  if (!spreadsheetId) {
    await setUserSpreadsheetId(session.sub, null);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ spreadsheetId: "" });
  }
  const user = await setUserSpreadsheetId(session.sub, spreadsheetId);
  logDone(guard.requestId, route, 200);
  return NextResponse.json({
    spreadsheetId: user?.spreadsheetId ?? spreadsheetId,
  });
}
