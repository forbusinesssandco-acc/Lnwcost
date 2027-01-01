import { NextResponse } from "next/server";
import { DriveError, exportSpreadsheetAsXlsx } from "@/lib/drive/files";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { neutralizeXlsxFormulas } from "@/lib/sheets/neutralize-xlsx";

const XLSX_EXPORT_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function exportFailure(error: unknown): { status: number; error: string } {
  if (error instanceof DriveError) {
    if (error.status === 401) return { status: 401, error: "เซสชัน Google หมดอายุ เข้าสู่ระบบใหม่" };
    if (error.status === 403) {
      return {
        status: 403,
        error: "ดาวน์โหลดชีตนี้ไม่ได้ เปิดใน Google Sheets แล้วใช้ ไฟล์ → ดาวน์โหลด",
      };
    }
    if (error.status === 404) return { status: 404, error: "ไม่พบชีตใน Drive" };
  }
  return { status: 502, error: "ดาวน์โหลดไม่ได้" };
}

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/export-xlsx";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนดาวน์โหลด",
  );
  if (session instanceof NextResponse) return session;
  const spreadsheetId = parseSpreadsheetId(
    new URL(request.url).searchParams.get("spreadsheetId") ?? "",
  );
  if (!spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ไม่พบชีต" }, { status: 400 });
  }
  try {
    const file = await exportSpreadsheetAsXlsx(session.accessToken, spreadsheetId);
    const safe = neutralizeXlsxFormulas(file.bytes);
    logDone(guard.requestId, route, 200);
    return new NextResponse(Buffer.from(safe), {
      headers: {
        "Content-Type": XLSX_EXPORT_MIME,
        "Content-Disposition": `attachment; filename="${encodeURIComponent(file.name)}"`,
      },
    });
  } catch (error) {
    const failure = exportFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}