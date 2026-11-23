import { NextResponse } from "next/server";
import { z } from "zod";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSession } from "@/lib/security/session";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { renameSpreadsheet } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";

const bodySchema = z.object({
  spreadsheetId: z.string().min(8).max(200),
  title: z.string().trim().min(1).max(200),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/rename";
  const session = await requireSession();
  if (!session) {
    logDone(guard.requestId, route, 401);
    return NextResponse.json({ error: "เข้าสู่ระบบก่อนเปลี่ยนชื่อชีต" }, { status: 401 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  const spreadsheetId = parsed.success ? parseSpreadsheetId(parsed.data.spreadsheetId) : null;
  if (!parsed.success || !spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ชื่อหรือรหัสชีตไม่ถูกต้อง" }, { status: 400 });
  }
  try {
    await renameSpreadsheet(session.accessToken, spreadsheetId, parsed.data.title);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ spreadsheetId, title: parsed.data.title });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}