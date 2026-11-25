import { NextResponse } from "next/server";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSession } from "@/lib/security/session";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { readPoCatalog } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/catalog";
  const session = await requireSession();
  if (!session) {
    logDone(guard.requestId, route, 401);
    return NextResponse.json({ error: "เข้าสู่ระบบด้วย Google ก่อนอ่านชีต" }, { status: 401 });
  }
  const spreadsheetId = parseSpreadsheetId(new URL(request.url).searchParams.get("spreadsheetId") ?? "");
  if (!spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  try {
    const catalog = await readPoCatalog(session.accessToken, spreadsheetId);
    logDone(guard.requestId, route, 200);
    return NextResponse.json(catalog);
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}
