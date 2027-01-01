import { ISSUED_DOC_KINDS, TAB_NAMES } from "@/constants/sheets";
import { driveFileIdFromUrl, trashDriveFile } from "@/lib/drive/files";
import {
  issuedDocLineTabTitle,
  issuedDocTabTitle,
  allIssuedDocumentTabTitles,
} from "@/lib/sheets/issued-doc-tabs";
import type { IssuedSalesDocRecords } from "@/lib/sheets/build-issued-doc";
import { chooseIssuedKindSpreadsheetId } from "@/lib/sheets/issued-kind-spreadsheet";
import { dedupeIssuedCatalogRows, issuedSalesDocTableRows } from "@/lib/sheets/issued-sales-table";
import {
  ISSUED_SALES_SYNC_TABS,
  PURCHASE_TABS,
  SheetsError,
  batchRead,
  createIssuedKindSpreadsheet,
  findKindSpreadsheet,
  listMarkedKindSpreadsheets,
  flushGrids,
  prepareKindWorkbookUnlocked,
  prepareWorkbook,
  spreadsheetFileLive,
  stampKindSpreadsheet,
  tableRows,
  writeIssuedKindRows,
} from "@/lib/sheets/google-workbook-internals";
import {
  applyIssuedSalesDoc,
  cloneGrids,
  mergeIssuedCancelSnapshot,
  removeIssuedSalesDoc,
  sameRows,
  snapshotIssuedCancel,
  type SheetDeleteSnapshot,
} from "@/lib/sheets/mutate";
import { revertPurchase, revertPurchasesByPoNumber } from "@/lib/sheets/purchase";
import { tokenKey } from "@/lib/sheets/quota";
import {
  catalogEpoch,
  ISSUED_CATALOG_CACHE_MS,
  issuedCatalogCache,
  issuedCatalogInflight,
} from "@/lib/sheets/google-sheets-client";

/** ใบที่ออกจากแอป (issued_*) และมีลิงก์ Drive */
export async function readIssuedSalesDocuments(
  token: string,
  spreadsheetId: string,
  tabs = allIssuedDocumentTabTitles(),
): Promise<Record<string, string>[]> {
  const values = await batchRead(token, spreadsheetId, [...tabs, TAB_NAMES.salesDocs]);
  const rows = issuedSalesDocTableRows(values);
  return rows.filter((row) => (row.source ?? "").startsWith("issued_") && (row.drive_url ?? "").trim());
}

async function loadIssuedSalesDocumentsCatalog(
  token: string,
  mainSpreadsheetId: string,
  kinds: readonly (typeof ISSUED_DOC_KINDS)[number][],
): Promise<Record<string, string>[]> {
  const tabs = kinds.map((kind) => issuedDocTabTitle(kind)!);
  const [mainRows, kindSheets] = await Promise.all([
    readIssuedSalesDocuments(token, mainSpreadsheetId, tabs),
    listMarkedKindSpreadsheets(token).catch(() => new Map<string, string>()),
  ]);
  const kindRows = await Promise.all(
    kinds.map(async (kind) => {
      try {
        const kindSheetId = kindSheets.get(kind);
        if (!kindSheetId || kindSheetId === mainSpreadsheetId) return [];
        return await readIssuedSalesDocuments(token, kindSheetId, tabs);
      } catch {
        return [];
      }
    }),
  );
  return dedupeIssuedCatalogRows([mainRows, ...kindRows].flat(), driveFileIdFromUrl);
}

/** ฐานข้อมูลรวม + ชีตชนิดเอกสาร (lnwcostSheetKind) — ไม่ซ้ำตาม Drive file id */
export function readIssuedSalesDocumentsCatalog(
  token: string,
  mainSpreadsheetId: string,
  kinds: readonly (typeof ISSUED_DOC_KINDS)[number][] = ISSUED_DOC_KINDS,
): Promise<Record<string, string>[]> {
  const key = `${tokenKey(token)}:${mainSpreadsheetId}:issued-catalog:${kinds.join(",")}`;
  const cached = issuedCatalogCache.get(key);
  if (cached && Date.now() - cached.at < ISSUED_CATALOG_CACHE_MS) return Promise.resolve(cached.value);
  const pending = issuedCatalogInflight.get(key);
  if (pending) return pending;
  const epochKey = `${tokenKey(token)}:${mainSpreadsheetId}:catalog`;
  const epoch = catalogEpoch.get(epochKey) ?? 0;
  const run = loadIssuedSalesDocumentsCatalog(token, mainSpreadsheetId, kinds)
    .then((value) => {
      if ((catalogEpoch.get(epochKey) ?? 0) === epoch) issuedCatalogCache.set(key, { at: Date.now(), value });
      return value;
    })
    .finally(() => {
      if (issuedCatalogInflight.get(key) === run) issuedCatalogInflight.delete(key);
    });
  issuedCatalogInflight.set(key, run);
  return run;
}

/** หัวใบ + รายการจากแท็บตามชนิด — สำหรับแปลงเป็นขั้นถัดไป */
export async function readIssuedSalesDocumentDetail(
  token: string,
  spreadsheetId: string,
  kind: string,
  salesDocId: string,
): Promise<{ document: Record<string, string>; lines: Record<string, string>[] } | null> {
  const docTab = issuedDocTabTitle(kind);
  const lineTab = issuedDocLineTabTitle(kind);
  const id = salesDocId.trim();
  if (!docTab || !lineTab || !id) return null;
  const values = await batchRead(token, spreadsheetId, [docTab, lineTab]);
  const document = tableRows(values.get(docTab) ?? []).find(
    (row) => (row.doc_id ?? row.sales_doc_id ?? "").trim() === id,
  );
  if (!document) return null;
  const lines = tableRows(values.get(lineTab) ?? []).filter(
    (row) => (row.doc_id ?? row.sales_doc_id ?? "").trim() === id,
  );
  return { document, lines };
}

export async function cancelIssuedDocument(
  token: string,
  spreadsheetId: string,
  options: {
    createdBy: string;
    docNumber: string;
    kind: string;
    driveFileId: string;
    attachmentDriveFileIds?: string[];
    salesDocId?: string;
    purchaseId?: string;
  },
): Promise<{ ok: true; snapshot: SheetDeleteSnapshot }> {
  const attachmentDriveFileIds = [
    ...new Set(
      (options.attachmentDriveFileIds ?? [])
        .map((id) => id.trim())
        .filter((id) => id && id !== options.driveFileId),
    ),
  ];
  const trashAttachmentPdfs = async () => {
    for (const fileId of attachmentDriveFileIds) {
      await trashDriveFile(token, fileId);
    }
  };
  const salesDocIdRaw = options.salesDocId?.trim() ?? "";
  if (salesDocIdRaw.startsWith("drive:")) {
    await trashDriveFile(token, options.driveFileId);
    await trashAttachmentPdfs();
    return {
      ok: true,
      snapshot: { docIds: [salesDocIdRaw], tabs: {}, purchaseFolderIds: [] },
    };
  }
  const prepared = await prepareWorkbook(token, spreadsheetId, true);
  const before = cloneGrids(prepared.grids);
  let touched = false;
  const tabs = new Set<string>(ISSUED_SALES_SYNC_TABS);

  const purchaseId = options.purchaseId?.trim() ?? "";
  const docId =
    salesDocIdRaw &&
    !salesDocIdRaw.startsWith("purchase:") &&
    !salesDocIdRaw.startsWith("drive:")
      ? salesDocIdRaw
      : "";
  const removeOpts = {
    docId: docId || undefined,
    docNumber: options.docNumber,
    kind: options.kind,
    createdBy: options.createdBy,
  };
  let snapshot = snapshotIssuedCancel(prepared.grids, {
    ...removeOpts,
    purchaseId: purchaseId || undefined,
    fallbackDocId: docId || options.driveFileId,
  });

  if (purchaseId) {
    const reverted = revertPurchase(prepared.grids, { purchaseId, createdBy: options.createdBy });
    if (!reverted.ok) {
      if (reverted.status === 403) {
        const error = new Error(reverted.error) as Error & { status: number };
        error.status = 403;
        throw error;
      }
    } else {
      touched = true;
      for (const tab of PURCHASE_TABS) tabs.add(tab);
    }
  }

  const poNumber = options.kind === "po" ? options.docNumber.trim() : "";
  if (poNumber) {
    const reverted = revertPurchasesByPoNumber(prepared.grids, {
      poNumber,
      createdBy: options.createdBy,
    });
    if (reverted.ok) {
      touched = true;
      for (const tab of PURCHASE_TABS) tabs.add(tab);
    } else if (reverted.status === 403) {
      const error = new Error(reverted.error) as Error & { status: number };
      error.status = 403;
      throw error;
    }
  }

  const removed = removeIssuedSalesDoc(prepared.grids, removeOpts);
  if (removed.ok) touched = true;
  else if (removed.status === 403) {
    const error = new Error(removed.error) as Error & { status: number };
    error.status = 403;
    throw error;
  }

  if (touched) {
    await flushGrids(token, spreadsheetId, prepared.sheetIds, before, prepared.grids, [...tabs]);
  }

  const kindSheetId = await findKindSpreadsheet(token, options.kind);
  if (kindSheetId && kindSheetId !== spreadsheetId) {
    const kindPrepared = await prepareKindWorkbookUnlocked(token, kindSheetId, options.kind);
    const kindDocTab = issuedDocTabTitle(options.kind);
    const kindLineTab = issuedDocLineTabTitle(options.kind);
    const kindTabs = [kindDocTab, kindLineTab].filter((title): title is string => Boolean(title));
    const kindBefore = cloneGrids(kindPrepared.grids);
    snapshot = mergeIssuedCancelSnapshot(
      snapshot,
      snapshotIssuedCancel(kindPrepared.grids, {
        ...removeOpts,
        fallbackDocId: docId || options.driveFileId,
      }),
    );
    const kindRemoved = removeIssuedSalesDoc(kindPrepared.grids, removeOpts);
    if (!kindRemoved.ok && kindRemoved.status === 403) {
      const error = new Error(kindRemoved.error) as Error & { status: number };
      error.status = 403;
      throw error;
    }
    if (kindRemoved.ok && kindTabs.length === 2) {
      await flushGrids(
        token,
        kindSheetId,
        kindPrepared.sheetIds,
        kindBefore,
        kindPrepared.grids,
        kindTabs,
      );
    }
  }

  await trashDriveFile(token, options.driveFileId);
  await trashAttachmentPdfs();
  return { ok: true, snapshot };
}

/** สำเนาหัวใบ+รายการลงชีตตามชนิด once=ใช้รหัสครั้งนี้โดยไม่สร้างและไม่ประทับเครื่องหมาย */
export async function mirrorIssuedKindSpreadsheet(
  token: string,
  records: IssuedSalesDocRecords,
  createdBy: string,
  options: { preferredId?: string; once?: boolean; mainSpreadsheetId: string },
): Promise<{ spreadsheetId: string }> {
  const kind = (records.document.doc_kind ?? "").trim();
  const main = options.mainSpreadsheetId.trim();
  const preferred = options.preferredId?.trim() && options.preferredId.trim() !== main ? options.preferredId.trim() : "";
  if (options.once) {
    if (!preferred) return { spreadsheetId: main };
    if (!(await spreadsheetFileLive(token, preferred))) throw new SheetsError(404);
    await writeIssuedKindRows(token, preferred, records, createdBy);
    return { spreadsheetId: preferred };
  }
  const preferredLive = preferred ? await spreadsheetFileLive(token, preferred) : false;
  const markedRaw = await findKindSpreadsheet(token, kind);
  const marked = markedRaw && markedRaw !== main ? markedRaw : null;
  const chosen = chooseIssuedKindSpreadsheetId({
    preferredId: preferred,
    preferredLive,
    markedId: marked,
  });
  const spreadsheetId = chosen ?? (await createIssuedKindSpreadsheet(token, kind));
  await stampKindSpreadsheet(token, spreadsheetId, kind);
  await writeIssuedKindRows(token, spreadsheetId, records, createdBy);
  return { spreadsheetId };
}

export async function syncIssuedSalesDocument(
  token: string,
  spreadsheetId: string,
  records: IssuedSalesDocRecords,
  createdBy: string,
): Promise<{ ok: boolean; status?: number }> {
  const prepared = await prepareWorkbook(token, spreadsheetId, true);
  const before = cloneGrids(prepared.grids);
  const applied = applyIssuedSalesDoc(prepared.grids, records, createdBy);
  if (!applied.ok) return { ok: false, status: applied.status };
  const changed = ISSUED_SALES_SYNC_TABS.some(
    (tab) => !sameRows(before[tab]?.rows ?? [], prepared.grids[tab]?.rows ?? []),
  );
  if (!changed) return { ok: true };
  await flushGrids(token, spreadsheetId, prepared.sheetIds, before, prepared.grids, ISSUED_SALES_SYNC_TABS);
  return { ok: true };
}