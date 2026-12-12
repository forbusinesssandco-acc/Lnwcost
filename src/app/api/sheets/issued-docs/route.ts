import { NextResponse } from "next/server";
import { z } from "zod";
import { SUPPLIER_QUOTE_DRIVE_KIND } from "@/constants/drive-folders";
import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import {
  DriveError,
  driveFileIdFromUrl,
  driveFolderIdFromUrl,
  findIssuedDocPdfInFolder,
  findIssuedKindDriveFolderId,
  listPdfFilesInFolder,
  listPdfFilesInFolderDetailed,
} from "@/lib/drive/files";
import {
  attachmentFileMatchesQuoteRef,
  isIssuedKindAttachmentPdf,
  issuedDocNumberFromDrivePdfFileName,
} from "@/lib/po/drive-pdf-name";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import {
  cancelIssuedDocument,
  readIssuedLineCountsByDocId,
  readIssuedSalesDocumentsCatalog,
} from "@/lib/issued-doc";
import { readPurchasePoRows } from "@/lib/sheets/google";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { sheetsFailure } from "@/lib/sheets/messages";

const cancelBodySchema = z.object({
  spreadsheetId: z.string().min(8).max(120),
  salesDocId: z.string().max(300).optional(),
  kind: z.enum(["po", "pqt", "inv", "ivi", "bn", "rcpt"]),
  docNumber: z.string().min(1).max(80),
  driveFileId: z.string().regex(/^[a-zA-Z0-9_-]{10,128}$/),
});

function driveFailure(error: unknown): { status: number; error: string } {
  if (error instanceof DriveError) {
    if (error.status === 401)
      return { status: 401, error: "เซสชัน Google หมดอายุ เข้าสู่ระบบใหม่" };
    if (error.status === 403)
      return { status: 403, error: "ลบไฟล์ใน Drive ไม่ได้ ออกจากระบบแล้วเข้าใหม่" };
  }
  return { status: 502, error: "ติดต่อ Google Drive ไม่ได้" };
}

type IssuedDocPayload = {
  salesDocId: string;
  kind: string;
  number: string;
  docDate: string;
  companyName: string;
  counterpartyName: string;
  driveUrl: string;
  driveFileId: string;
  createdAt: string;
  lineCount: number;
  statedTotal: string;
  vatAmount: string;
  paymentTerms: string;
  dueDate: string;
  customerReferenceNo: string;
  remarks: string;
  attachments?: { driveFileId: string; name: string; driveUrl: string }[];
};

type DrivePdfFile = { id: string; name: string; url: string; attachedPo?: string };

function attachPoQuotePdfs(documents: IssuedDocPayload[], folderPdfs: DrivePdfFile[]): IssuedDocPayload[] {
  const issuedIds = new Set(documents.map((row) => row.driveFileId));
  const attachmentFiles = folderPdfs.filter(
    (file) => !issuedIds.has(file.id) && isIssuedKindAttachmentPdf(file.name),
  );
  if (attachmentFiles.length === 0) return documents;

  const poRows = documents.filter((row) => row.kind === "po");
  const byPoNumber = new Map<string, DrivePdfFile[]>();
  const unlinked: DrivePdfFile[] = [];

  for (const file of attachmentFiles) {
    let poNumber = file.attachedPo?.trim() ?? "";
    if (!poNumber) {
      for (const po of poRows) {
        const ref = po.customerReferenceNo.trim();
        if (ref && attachmentFileMatchesQuoteRef(file.name, ref)) {
          poNumber = po.number;
          break;
        }
      }
    }
    if (poNumber) {
      const bucket = byPoNumber.get(poNumber) ?? [];
      bucket.push(file);
      byPoNumber.set(poNumber, bucket);
    } else {
      unlinked.push(file);
    }
  }

  if (poRows.length === 1 && unlinked.length > 0) {
    const only = poRows[0].number;
    const bucket = byPoNumber.get(only) ?? [];
    byPoNumber.set(only, [...bucket, ...unlinked]);
    unlinked.length = 0;
  }

  return documents.map((row) => {
    if (row.kind !== "po") return row;
    const files = byPoNumber.get(row.number);
    if (!files?.length) return row;
    return {
      ...row,
      attachments: files.map((file) => ({
        driveFileId: file.id,
        name: file.name,
        driveUrl: file.url,
      })),
    };
  });
}

function rowToDocument(
  row: Record<string, string>,
  lineCount: number,
): IssuedDocPayload | null {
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
    lineCount,
    statedTotal: (row.stated_total ?? row.total ?? "").trim(),
    vatAmount: (row.vat_amount ?? "").trim(),
    paymentTerms: (row.payment_terms ?? "").trim(),
    dueDate: (row.due_date ?? "").trim(),
    customerReferenceNo: (row.reference_no ?? "").trim(),
    remarks: (row.remarks ?? "").trim(),
  };
}

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/issued-docs";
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
    const [issuedRows, purchaseRows, lineCounts] = await Promise.all([
      readIssuedSalesDocumentsCatalog(session.accessToken, spreadsheetId),
      readPurchasePoRows(session.accessToken, spreadsheetId),
      readIssuedLineCountsByDocId(session.accessToken, spreadsheetId),
    ]);
    const documents: IssuedDocPayload[] = issuedRows
      .map((row) => {
        const docId = (row.doc_id ?? row.sales_doc_id ?? "").trim();
        return rowToDocument(row, lineCounts.get(docId) ?? 0);
      })
      .filter((row): row is IssuedDocPayload => row != null);
    const knownDriveIds = new Set(documents.map((row) => row.driveFileId));
    const knownNumbers = new Set(
      documents.map((row) => row.number.trim()).filter(Boolean),
    );

    for (const kind of ISSUED_DOC_KINDS) {
      const folderId = await findIssuedKindDriveFolderId(session.accessToken, kind);
      if (!folderId) continue;
      const pdfs = await listPdfFilesInFolder(session.accessToken, folderId);
      for (const file of pdfs) {
        if (knownDriveIds.has(file.id)) continue;
        const number = issuedDocNumberFromDrivePdfFileName(file.name);
        if (!number) continue;
        knownDriveIds.add(file.id);
        knownNumbers.add(number);
        documents.push({
          salesDocId: `drive:${file.id}`,
          kind,
          number,
          docDate: "",
          companyName: "",
          counterpartyName: "",
          driveUrl: file.url,
          driveFileId: file.id,
          createdAt: "",
          lineCount: 0,
          statedTotal: "",
          vatAmount: "",
          paymentTerms: "",
          dueDate: "",
          customerReferenceNo: "",
          remarks: "",
        });
      }
    }

    const purchaseExtras = await Promise.all(
      purchaseRows.map(async (purchase) => {
        if (knownNumbers.has(purchase.poNumber)) return null;
        const folderId = driveFolderIdFromUrl(purchase.folderUrl);
        if (!folderId) return null;
        const file = await findIssuedDocPdfInFolder(
          session.accessToken,
          folderId,
          purchase.poNumber,
        );
        if (!file) return null;
        return {
          salesDocId: purchase.purchaseId
            ? `purchase:${purchase.purchaseId}`
            : `purchase:${purchase.poNumber}`,
          kind: "po",
          number: purchase.poNumber,
          docDate: purchase.purchasedAt,
          companyName: "",
          counterpartyName: purchase.supplierName,
          driveUrl: file.url,
          driveFileId: file.id,
          createdAt: purchase.createdAt || purchase.purchasedAt,
          lineCount: 0,
          statedTotal: "",
          vatAmount: "",
          paymentTerms: "",
          dueDate: "",
          customerReferenceNo: "",
          remarks: "",
        } satisfies IssuedDocPayload;
      }),
    );
    for (const extra of purchaseExtras) {
      if (!extra) continue;
      documents.push(extra);
      knownNumbers.add(extra.number.trim());
    }

    documents.sort((a, b) =>
      (b.createdAt || b.number).localeCompare(a.createdAt || a.number, "th"),
    );

    const [supplierFolderId, poFolderId] = await Promise.all([
      findIssuedKindDriveFolderId(session.accessToken, SUPPLIER_QUOTE_DRIVE_KIND),
      findIssuedKindDriveFolderId(session.accessToken, "po"),
    ]);
    const attachmentPdfLists = await Promise.all(
      [supplierFolderId, poFolderId]
        .filter((id): id is string => Boolean(id))
        .map((folderId) => listPdfFilesInFolderDetailed(session.accessToken, folderId)),
    );
    const attachmentPdfs = attachmentPdfLists.flat();
    const payload =
      attachmentPdfs.length > 0 ? attachPoQuotePdfs(documents, attachmentPdfs) : documents;

    logDone(guard.requestId, route, 200);
    return NextResponse.json({ documents: payload });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}

export async function DELETE(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/issued-docs";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนยกเลิกเอกสาร",
  );
  if (session instanceof NextResponse) return session;
  const parsed = cancelBodySchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json(
      { error: "ข้อมูลยกเลิกเอกสารไม่ครบ" },
      { status: 400 },
    );
  }
  const spreadsheetId = parseSpreadsheetId(parsed.data.spreadsheetId);
  if (!spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  const salesDocId = parsed.data.salesDocId?.trim() ?? "";
  const purchaseId = salesDocId.startsWith("purchase:")
    ? salesDocId.slice("purchase:".length).trim()
    : "";
  try {
    await cancelIssuedDocument(session.accessToken, spreadsheetId, {
      createdBy: session.sub,
      docNumber: parsed.data.docNumber,
      kind: parsed.data.kind,
      driveFileId: parsed.data.driveFileId,
      salesDocId: salesDocId || undefined,
      purchaseId: purchaseId || undefined,
    });
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const status =
      error instanceof Error &&
      "status" in error &&
      typeof (error as { status?: unknown }).status === "number"
        ? (error as { status: number }).status
        : null;
    if (status === 403 || status === 404) {
      logDone(guard.requestId, route, status);
      return NextResponse.json(
        {
          error: error instanceof Error ? error.message : "ยกเลิกเอกสารไม่สำเร็จ",
        },
        { status },
      );
    }
    if (
      error instanceof DriveError ||
      (error instanceof Error && error.message === "drive_failed")
    ) {
      const failure = driveFailure(error);
      logDone(guard.requestId, route, failure.status);
      return NextResponse.json(
        { error: failure.error },
        { status: failure.status },
      );
    }
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}
