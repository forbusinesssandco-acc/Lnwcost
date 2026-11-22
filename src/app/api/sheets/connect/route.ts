import { NextResponse } from "next/server";
import { z } from "zod";
import { setUserSpreadsheetId } from "@/lib/db/users";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSession } from "@/lib/security/session";
import { healSpreadsheet, readOwner } from "@/lib/sheets/google";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { sheetsFailure } from "@/lib/sheets/messages";

const bodySchema = z.object({ input: z.string().min(8).max(500) });

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/connect";
  const session = await requireSession();
  if (!session) {
    logDone(guard.requestId, route, 401);
    return NextResponse.json({ error: "เข้าสู่ระบบด้วย Google ก่อนเชื่อมชีต" }, { status: 401 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  const spreadsheetId = parsed.success ? parseSpreadsheetId(parsed.data.input) : null;
  if (!spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "วางลิงก์ Google Sheet หรือรหัสชีตที่ถูกต้อง" }, { status: 400 });
  }
  try {
    const healed = await healSpreadsheet(session.accessToken, spreadsheetId);
    const ownerEmail = await readOwner(session.accessToken, spreadsheetId);
    await setUserSpreadsheetId(session.sub, spreadsheetId);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({
      spreadsheetId,
      title: healed.title,
      ownerEmail,
      createdTabs: healed.createdTabs,
      addedHeaders: healed.addedHeaders,
      url: `https://docs.google.com/spreadsheets/d/${spreadsheetId}`,
    });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}
