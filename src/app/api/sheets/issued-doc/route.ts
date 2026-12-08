import { NextResponse } from "next/server";
import { z } from "zod";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import { issuedDocDetailFromSheetRows } from "@/lib/po/launch-from-issued-doc";
import { buildIssuedSalesDocRecords } from "@/lib/sheets/build-issued-doc";
import { readIssuedSalesDocumentDetail, syncIssuedSalesDocument } from "@/lib/sheets/google";
import { parseSpreadsheetId, supplierIdFromName } from "@/lib/sheets/ids";
import { sheetsFailure } from "@/lib/sheets/messages";

const cleaned = (max: number) =>
  z
    .string()
    .max(max)
    .transform((value) =>
      value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim(),
    );

const lineSchema = z.object({
  id: z.string().min(8).max(200),
  description: cleaned(500),
  quantity: cleaned(40),
  unit: cleaned(40),
  unitPrice: cleaned(40),
  discount: cleaned(40),
});

const documentSchema = z.object({
  companyId: z.string().uuid(),
  kind: z.enum(["po", "pqt", "inv", "bn", "rcpt"]),
  docNumber: cleaned(80),
  docDate: cleaned(40),
  deliveryDate: cleaned(40).optional(),
  paymentTerms: cleaned(200).optional(),
  remarks: cleaned(2000).optional(),
  includeVat: z.boolean(),
  driveUrl: cleaned(500).optional(),
  partyName: cleaned(200),
  partyAddress: cleaned(500),
  partyTaxId: cleaned(20),
  partyPhone: cleaned(40),
  partyEmail: cleaned(120),
  partyContact: cleaned(120).optional(),
  companyName: cleaned(200),
  companyAddress: cleaned(500),
  companyTaxId: cleaned(20),
  companyPhone: cleaned(40),
  companyEmail: cleaned(120),
  buyerName: cleaned(120),
  lines: z.array(lineSchema).min(1).max(200),
});

const bodySchema = z.object({
  spreadsheetId: z.string().min(8).max(120),
  document: documentSchema,
});

const readQuerySchema = z.object({
  spreadsheetId: z.string().min(8).max(120),
  kind: z.enum(ISSUED_DOC_KINDS),
  salesDocId: z.string().min(1).max(300),
});

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/issued-doc";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนอ่านชีต",
  );
  if (session instanceof NextResponse) return session;
  const url = new URL(request.url);
  const parsed = readQuerySchema.safeParse({
    spreadsheetId: url.searchParams.get("spreadsheetId") ?? "",
    kind: url.searchParams.get("kind") ?? "",
    salesDocId: url.searchParams.get("salesDocId") ?? "",
  });
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ระบุชีต ชนิดใบ และ doc_id" }, { status: 400 });
  }
  const spreadsheetId = parseSpreadsheetId(parsed.data.spreadsheetId);
  if (!spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  try {
    const rows = await readIssuedSalesDocumentDetail(
      session.accessToken,
      spreadsheetId,
      parsed.data.kind,
      parsed.data.salesDocId,
    );
    if (!rows) {
      logDone(guard.requestId, route, 404);
      return NextResponse.json({ error: "ไม่พบเอกสารในชีต" }, { status: 404 });
    }
    logDone(guard.requestId, route, 200);
    return NextResponse.json({
      document: issuedDocDetailFromSheetRows(parsed.data.kind, rows.document, rows.lines),
    });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/issued-doc";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนบันทึก",
  );
  if (session instanceof NextResponse) return session;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json(
      { error: "ข้อมูลใบไม่ครบหรือรูปแบบผิด" },
      { status: 400 },
    );
  }
  const spreadsheetId = parseSpreadsheetId(parsed.data.spreadsheetId);
  if (!spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  const document = parsed.data.document;
  if (!document.partyName.trim()) {
    logDone(guard.requestId, route, 422);
    return NextResponse.json(
      { error: "ใส่ชื่อซัพพลายเออร์ก่อนบันทึก" },
      { status: 422 },
    );
  }
  const now = new Date().toISOString();
  const records = buildIssuedSalesDocRecords(document, {
    createdBy: session.sub,
    counterpartyId: supplierIdFromName(document.partyName),
    now,
  });
  try {
    const result = await syncIssuedSalesDocument(
      session.accessToken,
      spreadsheetId,
      records,
      session.sub,
    );
    if (!result.ok) {
      logDone(guard.requestId, route, result.status ?? 403);
      return NextResponse.json(
        { error: "บันทึกใบลงชีตไม่ได้ (สิทธิ์ไม่พอหรือชีตถูกล็อก)" },
        { status: result.status ?? 403 },
      );
    }
    logDone(guard.requestId, route, 200);
    return NextResponse.json({
      ok: true,
      salesDocId: records.document.doc_id ?? records.document.sales_doc_id,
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
