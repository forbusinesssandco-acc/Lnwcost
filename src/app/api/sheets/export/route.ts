import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSession } from "@/lib/security/session";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { readTable } from "@/lib/sheets/google";
import { TAB_NAMES } from "@/constants/sheets";
import { sheetsFailure } from "@/lib/sheets/messages";

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/export";
  const session = await requireSession();
  if (!session) {
    logDone(guard.requestId, route, 401);
    return NextResponse.json({ error: "เข้าสู่ระบบก่อนส่งออกข้อมูล" }, { status: 401 });
  }
  const spreadsheetId = parseSpreadsheetId(new URL(request.url).searchParams.get("spreadsheetId") ?? "");
  if (!spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  try {
    const book = XLSX.utils.book_new();
    for (const tab of Object.values(TAB_NAMES)) {
      const rows = await readTable(session.accessToken, spreadsheetId, tab);
      const headers = rows.length > 0 ? Object.keys(rows[0] ?? {}) : [];
      const grid = [headers, ...rows.map((row) => headers.map((header) => row[header] ?? ""))];
      XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(grid), tab.slice(0, 31));
    }
    const buffer = XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
    logDone(guard.requestId, route, 200);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="procurement-export.xlsx"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}
