import { NextResponse } from "next/server";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSession } from "@/lib/security/session";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { healSpreadsheet, readOwner, readSpreadsheetTitle, readTable } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/history";
  const session = await requireSession();
  if (!session) {
    logDone(guard.requestId, route, 401);
    return NextResponse.json({ error: "เข้าสู่ระบบด้วย Google ก่อนอ่านชีต" }, { status: 401 });
  }
  const url = new URL(request.url);
  const spreadsheetId = parseSpreadsheetId(url.searchParams.get("spreadsheetId") ?? "");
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
    const healed = await healSpreadsheet(session.accessToken, spreadsheetId);
    const [quotes, history, suppliers, ownerEmail] = await Promise.all([
      readTable(session.accessToken, spreadsheetId, "quotes_and_bills"),
      readTable(session.accessToken, spreadsheetId, "price_history"),
      readTable(session.accessToken, spreadsheetId, "suppliers"),
      readOwner(session.accessToken, spreadsheetId),
    ]);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({
      title: healed.title,
      ownerEmail,
      quotes: quotes.map((row) => ({
        docId: row.doc_id ?? "",
        supplierName: row.supplier_name ?? "",
        docType: row.doc_type ?? "",
        docDate: row.doc_date ?? "",
        statedTotal: row.stated_total ?? "",
        calculatedTotal: row.calculated_total ?? "",
        totalsMatch: row.totals_match ?? "",
        createdBy: row.created_by ?? "",
      })),
      offers: history.map((row) => ({
        supplierId: row.supplier_id ?? "",
        supplierName: row.supplier_name ?? "",
        itemName: row.item_name ?? "",
        standardUnit: row.standard_unit ?? "",
        unitPrice: row.effective_unit_price ?? "",
        recordedAt: row.recorded_at ?? "",
        sku: row.sku ?? "",
      })),
      suppliers: suppliers.map((row) => ({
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
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}
