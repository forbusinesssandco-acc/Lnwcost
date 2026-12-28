import { NextResponse } from "next/server";
import { z } from "zod";
import { SUPPLIER_QUOTE_DRIVE_KIND } from "@/constants/drive-folders";
import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import {
  DriveError,
  driveFileIdFromUrl,
  driveFolderIdFromUrl,
  findIssuedDocPdfInFolder,
  listLnwcostFolderIdsByKind,
  listPdfFilesInFolderDetailed,
} from "@/lib/drive/files";
import {
  isIssuedKindAttachmentPdf,
  issuedDocNumberFromDrivePdfFileName,
} from "@/lib/po/drive-pdf-name";
import { attachPoQuotePdfs } from "@/lib/po/po-quote-attachments";
import { safeGoogleHref } from "@/lib/google-external-links";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { insertSheetTrashEntry } from "@/lib/db/sheet-trash";
import { isDbConfigured } from "@/lib/db/client";
import { withSheetMutationLock } from "@/lib/db/sheet-mutation-lock";
import { cancelIssuedDocument, readIssuedSalesDocumentsCatalog, readPurchasePoRows } from "@/lib/issued-doc";
import { poRecordIdsFromDeleteSnapshot, purgeGoodsWatchPoRecords } from "@/lib/sheets/goods-watch";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { sheetsFailure } from "@/lib/sheets/messages";

const driveIdSchema = z.string().regex(/^[a-zA-Z0-9_-]{10,128}$/);

const cancelBodySchema = z.object({
  spreadsheetId: z.string().min(8).max(120),
  salesDocId: z.string().max(300).optional(),
  kind: z.enum(ISSUED_DOC_KINDS),
  docNumber: z.string().min(1).max(80),
  driveFileId: driveIdSchema,
  attachmentDriveFileIds: z.array(driveIdSchema).max(50).optional(),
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

function rowToDocument(
  row: Record<string, string>,
  lineCount: number,
): IssuedDocPayload | null {
  const rawUrl = (row.drive_url ?? "").trim();
  const driveFileId = driveFileIdFromUrl(rawUrl);
  if (!driveFileId) return null;
  const driveUrl = safeGoogleHref(rawUrl) ?? `https://drive.google.com/file/d/${driveFileId}/view`;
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
    const driveListsPromise = listLnwcostFolderIdsByKind(session.accessToken).then(async (folderByKind) => {
      const supplierFolderId = folderByKind.get(SUPPLIER_QUOTE_DRIVE_KIND);
      const [driveKindLists, supplierPdfs] = await Promise.all([
        Promise.all(
          ISSUED_DOC_KINDS.map(async (kind) => {
            const folderId = folderByKind.get(kind);
            if (!folderId) {
              return { kind, pdfs: [] as Awaited<ReturnType<typeof listPdfFilesInFolderDetailed>> };
            }
            return { kind, pdfs: await listPdfFilesInFolderDetailed(session.accessToken, folderId) };
          }),
        ),
        supplierFolderId
          ? listPdfFilesInFolderDetailed(session.accessToken, supplierFolderId)
          : Promise.resolve([]),
      ]);
      return { driveKindLists, supplierPdfs };
    });
    const [issuedRows, purchaseRows, driveLists] = await Promise.all([
      readIssuedSalesDocumentsCatalog(session.accessToken, spreadsheetId),
      readPurchasePoRows(session.accessToken, spreadsheetId),
      driveListsPromise,
    ]);
    const { driveKindLists, supplierPdfs } = driveLists;
    const documents: IssuedDocPayload[] = issuedRows
      .map((row) => rowToDocument(row, 0))
      .filter((row): row is IssuedDocPayload => row != null);
    const knownDriveIds = new Set(documents.map((row) => row.driveFileId));
    const knownNumbers = new Set(
      documents.map((row) => row.number.trim()).filter(Boolean),
    );

    for (const { kind, pdfs } of driveKindLists) {
      for (const file of pdfs) {
        if (knownDriveIds.has(file.id)) continue;
        const number = issuedDocNumberFromDrivePdfFileName(file.name);
        if (!number || knownNumbers.has(number)) continue;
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

    const poPdfs = driveKindLists.find((entry) => entry.kind === "po")?.pdfs ?? [];
    const attachmentPdfs = [...supplierPdfs, ...poPdfs];
    const payload =
      attachmentPdfs.length > 0
        ? attachPoQuotePdfs(
            documents,
            attachmentPdfs,
            new Set(documents.map((row) => row.driveFileId)),
            isIssuedKindAttachmentPdf,
          )
        : documents;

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
  if (parsed.data.kind === "po" && !isDbConfigured()) {
    logDone(guard.requestId, route, 503);
    return NextResponse.json({ error: "ต้องตั้งค่า DATABASE_URL ก่อนยกเลิกใบสั่งซื้อ" }, { status: 503 });
  }
  const purchaseId = salesDocId.startsWith("purchase:")
    ? salesDocId.slice("purchase:".length).trim()
    : "";
  const attachmentDriveFileIds = [
    ...new Set(
      (parsed.data.attachmentDriveFileIds ?? [])
        .map((id) => id.trim())
        .filter((id) => id && id !== parsed.data.driveFileId),
    ),
  ];
  const driveFileIdsForTrash = [parsed.data.driveFileId, ...attachmentDriveFileIds];
  try {
    const cancelAndClean = async () => {
      const { snapshot } = await cancelIssuedDocument(session.accessToken, spreadsheetId, {
      createdBy: session.sub,
      docNumber: parsed.data.docNumber,
      kind: parsed.data.kind,
      driveFileId: parsed.data.driveFileId,
      attachmentDriveFileIds,
      salesDocId: salesDocId || undefined,
      purchaseId: purchaseId || undefined,
      });
      let calendarCleanupFailed = false;
      if (parsed.data.kind === "po") {
        const poIds = poRecordIdsFromDeleteSnapshot(snapshot);
        if (poIds.length > 0) {
          try {
            await purgeGoodsWatchPoRecords(session.accessToken, spreadsheetId, poIds);
          } catch {
            calendarCleanupFailed = true;
          }
        }
      }
      return { snapshot, calendarCleanupFailed };
    };
    const { snapshot, calendarCleanupFailed } = parsed.data.kind === "po"
      ? await withSheetMutationLock(spreadsheetId, cancelAndClean)
      : await cancelAndClean();
    let trashId: string | null = null;
    try {
      trashId = await insertSheetTrashEntry({
        googleSub: session.sub,
        spreadsheetId,
        snapshot,
        driveFileIds: driveFileIdsForTrash,
      });
    } catch {
      trashId = null;
    }
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true, snapshot, trashId, calendarCleanupFailed });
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
