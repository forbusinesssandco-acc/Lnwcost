import { ISSUED_DOC_KINDS, TAB_NAMES } from "@/constants/sheets";
import { driveFileIdFromUrl, trashDriveFile } from "@/lib/drive/files";
import {
  issuedDocLineTabTitle,
  issuedDocTabTitle,
  allIssuedDocumentTabTitles,
  allIssuedLineTabTitles,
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
import { applyIssuedSalesDoc, cloneGrids, removeIssuedSalesDoc, sameRows } from "@/lib/sheets/mutate";
import { revertPurchase, revertPurchasesByPoNumber } from "@/lib/sheets/purchase";

/** ใบที่ออกจากแอป (issued_*) และมีลิงก์ Drive */
export async function readIssuedSalesDocuments(
  token: string,
  spreadsheetId: string,
): Promise<Record<string, string>[]> {
  const values = await batchRead(token, spreadsheetId, [...allIssuedDocumentTabTitles(), TAB_NAMES.salesDocs]);
  const rows = issuedSalesDocTableRows(values);
  return rows.filter((row) => (row.source ?? "").startsWith("issued_") && (row.drive_url ?? "").trim());
}

/** ฐานข้อมูลรวม + ชีตชนิดเอกสาร (lnwcostSheetKind) — ไม่ซ้ำตาม Drive file id */
export async function readIssuedSalesDocumentsCatalog(
  token: string,
  mainSpreadsheetId: string,
): Promise<Record<string, string>[]> {
  const mainRows = await readIssuedSalesDocuments(token, mainSpreadsheetId);
  let marked = new Map<string, string>();
  try {
    marked = await listMarkedKindSpreadsheets(token);
  } catch {
    marked = new Map();
  }
  const kindRows = await Promise.all(
    ISSUED_DOC_KINDS.map(async (kind) => {
      try {
        const kindSheetId = marked.get(kind) || (await findKindSpreadsheet(token, kind));
        if (!kindSheetId || kindSheetId === mainSpreadsheetId) return [];
        return await readIssuedSalesDocuments(token, kindSheetId);
      } catch {
        return [];
      }
    }),
  );
  return dedupeIssuedCatalogRows([mainRows, ...kindRows].flat(), driveFileIdFromUrl);
}

/** นับแถวรายการต่อ doc_id จากแท็บ *_document_lines */
export async function readIssuedLineCountsByDocId(
  token: string,
  spreadsheetId: string,
): Promise<Map<string, number>> {
  const values = await batchRead(token, spreadsheetId, [...allIssuedLineTabTitles()]);
  const counts = new Map<string, number>();
  for (const title of allIssuedLineTabTitles()) {
    for (const row of tableRows(values.get(title) ?? [])) {
      const docId = (row.doc_id ?? row.sales_doc_id ?? "").trim();
      if (!docId) continue;
      counts.set(docId, (counts.get(docId) ?? 0) + 1);
    }
  }
  return counts;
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
    salesDocId?: string;
    purchaseId?: string;
  },
): Promise<{ ok: true }> {
  const prepared = await prepareWorkbook(token, spreadsheetId, true);
  const before = cloneGrids(prepared.grids);
  let touched = false;
  const tabs = new Set<string>(ISSUED_SALES_SYNC_TABS);

  const purchaseId = options.purchaseId?.trim() ?? "";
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

  const salesDocIdRaw = options.salesDocId?.trim() ?? "";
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
  return { ok: true };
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