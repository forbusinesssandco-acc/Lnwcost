import { NextResponse } from "next/server";
import { TAB_NAMES } from "@/constants/sheets";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { readTables } from "@/lib/sheets/google";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { sheetsFailure } from "@/lib/sheets/messages";

const CAPTURED_TABS = [
  TAB_NAMES.quotes,
  TAB_NAMES.lines,
  TAB_NAMES.suppliers,
] as const;

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/captured";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนอ่านชีต",
  );
  if (session instanceof NextResponse) return session;
  const spreadsheetId = parseSpreadsheetId(
    new URL(request.url).searchParams.get("spreadsheetId") ?? "",
  );
  if (!spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  try {
    const { title, tables } = await readTables(
      session.accessToken,
      spreadsheetId,
      [...CAPTURED_TABS],
    );
    const [quotes, lines, suppliers] = tables;
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ title, quotes, lines, suppliers });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}
