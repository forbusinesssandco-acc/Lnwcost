import { NextResponse } from "next/server";
import { z } from "zod";
import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import {
  buildIssuedSalesDocRecords,
  issuedDocDetailFromSheetRows,
  issuedDocPostBodySchema,
  mirrorIssuedKindSpreadsheet,
  readIssuedSalesDocumentDetail,
  syncIssuedSalesDocument,
} from "@/lib/issued-doc";
import { issuedDocKindLabel, issuedKindSpreadsheetTitle } from "@/lib/po/issued-doc-labels";
import { parseSpreadsheetId, partyIdFromNameAndBranch } from "@/lib/sheets/ids";
import { sheetsFailure } from "@/lib/sheets/messages";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";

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
  const parsed = issuedDocPostBodySchema.safeParse(await request.json().catch(() => null));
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
    counterpartyId: partyIdFromNameAndBranch(
      document.partyName,
      document.counterpartyBranch ?? "",
      document.counterpartyBranchCode ?? "",
    ),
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
    let kindSpreadsheetId: string | undefined;
    let kindError: string | undefined;
    const kindLabel = issuedDocKindLabel(document.kind);
    const kindSheetName = issuedKindSpreadsheetTitle(document.kind);
    try {
      if (parsed.data.kindSheetOnce && !parsed.data.kindSheetId?.trim()) {
        throw new Error("missing_kind_sheet");
      }
      const mirrored = await mirrorIssuedKindSpreadsheet(session.accessToken, records, session.sub, {
        preferredId: parsed.data.kindSheetId,
        once: parsed.data.kindSheetOnce,
        mainSpreadsheetId: spreadsheetId,
      });
      kindSpreadsheetId = mirrored.spreadsheetId;
    } catch {
      kindError = parsed.data.kindSheetOnce
        ? `บันทึก${kindLabel}ลงชีตที่เลือกไม่สำเร็จ ลองบันทึกอีกครั้ง`
        : `บันทึก${kindLabel}ลงชีต ${kindSheetName} ไม่สำเร็จ ลองบันทึกอีกครั้ง`;
    }
    if (kindError) {
      logDone(guard.requestId, route, 502);
      return NextResponse.json({ error: kindError }, { status: 502 });
    }
    logDone(guard.requestId, route, 200);
    return NextResponse.json({
      ok: true,
      salesDocId: records.document.doc_id ?? records.document.sales_doc_id,
      kindSpreadsheetId: parsed.data.kindSheetOnce ? undefined : kindSpreadsheetId,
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
