import { NextResponse } from "next/server";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import {
  readHistoryTables,
  readOwner,
  readSpreadsheetTitle,
} from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";
import { sheetFlagTrue } from "@/lib/sheets/sheet-flag";

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/history";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนอ่านชีต",
  );
  if (session instanceof NextResponse) return session;
  const url = new URL(request.url);
  const spreadsheetId = parseSpreadsheetId(
    url.searchParams.get("spreadsheetId") ?? "",
  );
  if (!spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  const ownerOnly = url.searchParams.get("view") === "owner";
  try {
    if (ownerOnly) {
      const [ownerEmail, title] = await Promise.all([
        readOwner(session.accessToken, spreadsheetId),
        readSpreadsheetTitle(session.accessToken, spreadsheetId),
      ]);
      logDone(guard.requestId, route, 200);
      return NextResponse.json({ ownerEmail, title });
    }
    const view = url.searchParams.get("view");
    const bundle = await readHistoryTables(
      session.accessToken,
      spreadsheetId,
      view === "ids" ? "ids" : "full",
    );
    logDone(guard.requestId, route, 200);
    if (view === "ids") {
      return NextResponse.json({
        title: bundle.title,
        quotes: bundle.quotes.map((row) => ({ docId: row.doc_id ?? "" })),
      });
    }
    return NextResponse.json({
      title: bundle.title,
      ownerEmail: bundle.ownerEmail,
      quotes: bundle.quotes.map((row) => ({
        docId: row.doc_id ?? "",
        supplierName: row.supplier_name ?? "",
        docType: row.doc_type ?? "",
        docDate: row.doc_date ?? "",
        statedTotal: row.stated_total ?? "",
        calculatedTotal: row.calculated_total ?? "",
        totalsMatch: sheetFlagTrue(row.totals_match) ? "true" : "false",
        createdBy: row.created_by ?? "",
      })),
      suppliers: bundle.suppliers.map((row) => ({
        supplierId: row.supplier_id ?? "",
        supplierName: row.supplier_name ?? "",
        taxId: row.tax_id ?? "",
        note: row.note ?? "",
        createdAt: row.created_at ?? "",
      })),
    });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}
