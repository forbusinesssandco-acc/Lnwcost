import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSession } from "@/lib/security/session";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { readTables } from "@/lib/sheets/google";
import { headerLabelTh, requiredTabsInDisplayOrder, tabLabelTh } from "@/constants/sheet-labels";
import { sheetsFailure } from "@/lib/sheets/messages";

function xlsxContentDisposition(sheetTitle: string): string {
  const base = sheetTitle.trim().replace(/[\\/:*?"<>|\r\n]+/g, "_").trim().slice(0, 180);
  const stem = base || "procurement-export";
  const utf8Name = `${stem}.xlsx`;
  const asciiStem =
    stem
      .replace(/[^\x20-\x7E]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 120) || "procurement-export";
  return `attachment; filename="${asciiStem}.xlsx"; filename*=UTF-8''${encodeURIComponent(utf8Name)}`;
}

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/export";
  const session = await requireSession();
  if (!session) {
    logDone(guard.requestId, route, 401);
    return NextResponse.json({ error: "เข้าสู่ระบบก่อนส่งออก" }, { status: 401 });
  }
  const spreadsheetId = parseSpreadsheetId(new URL(request.url).searchParams.get("spreadsheetId") ?? "");
  if (!spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  try {
    const tabs = requiredTabsInDisplayOrder().map((entry) => entry.title);
    const { title: sheetTitle, tables } = await readTables(session.accessToken, spreadsheetId, tabs);
    const book = XLSX.utils.book_new();
    tabs.forEach((tab, index) => {
      const rows = tables[index] ?? [];
      const headers = rows.length > 0 ? Object.keys(rows[0] ?? {}) : [];
      const grid = [
        headers.map((header) => headerLabelTh(header)),
        headers,
        ...rows.map((row) => headers.map((header) => row[header] ?? "")),
      ];
      const sheetName = tabLabelTh(tab).replace(/[\\/?*[\]]/g, " ").trim().slice(0, 31) || tab.slice(0, 31);
      XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(grid), sheetName);
    });
    const buffer = XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
    logDone(guard.requestId, route, 200);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": xlsxContentDisposition(sheetTitle),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}
