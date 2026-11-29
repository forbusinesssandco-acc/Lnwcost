import { NextResponse } from "next/server";
import { driveFileIdFromUrl } from "@/lib/drive/files";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSession } from "@/lib/security/session";
import { readIssuedSalesDocuments } from "@/lib/sheets/google";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { sheetsFailure } from "@/lib/sheets/messages";

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/issued-docs";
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
    const rows = await readIssuedSalesDocuments(session.accessToken, spreadsheetId);
    const documents = rows
      .map((row) => {
        const driveUrl = (row.drive_url ?? "").trim();
        const driveFileId = driveFileIdFromUrl(driveUrl);
        if (!driveFileId) return null;
        return {
          salesDocId: row.doc_id ?? row.sales_doc_id ?? "",
          kind: row.doc_kind ?? "",
          number: row.doc_number ?? "",
          docDate: row.doc_date ?? "",
          companyName: row.company_name ?? "",
          counterpartyName: row.counterparty_name ?? "",
          driveUrl,
          driveFileId,
          createdAt: row.created_at ?? "",
        };
      })
      .filter((row): row is NonNullable<typeof row> => row != null)
      .sort((a, b) => (b.createdAt || b.number).localeCompare(a.createdAt || a.number, "th"));
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ documents });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}