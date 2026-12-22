import { headerRowsForSchema } from "@/lib/sheets/sheet-header-rows";
import { isProjectCostTab } from "@/constants/projects";
import { requiredTabsInDisplayOrder } from "@/constants/sheet-labels";
import { ISSUED_DOC_KINDS, REQUIRED_TABS, TAB_NAMES } from "@/constants/sheets";
import {
  issuedDocLineTabTitle,
  issuedDocTabTitle,
} from "@/lib/sheets/issued-doc-tabs";
import { uniqueSheetTitle } from "@/lib/sheet-title";
import { gridsMatchAppSchema } from "@/lib/sheets/heal";
import {
  applyCompanies,
  replaceCompanies,
  repairAllGrids,
  applyDocument,
  applySupplierRecords,
  cloneGrids,
  planOwnedRemoval,
  removeIssuedSalesDoc,
  restoredSheetRowKey,
  snapshotRowsForDeletion,
  type SheetDeleteSnapshot,
  sameRows,
  type TabGrid,
} from "@/lib/sheets/mutate";
import {
  applyPurchase,
  revertPurchase,
  listPurchasedItemRowIds,
  listPurchasedLineKeys,
  listWholeDocPurchasedSourceIds,
} from "@/lib/sheets/purchase";
import { quoteBusinessKey } from "@/lib/quote-data-key";
import {
  driveFolderIdFromUrl,
  trashDriveFolder,
  untrashDriveFile,
  untrashDriveFolder,
} from "@/lib/drive/files";
import type { SyncRecords } from "@/lib/sheets/rows";
import {
  DRIVE_V3,
  SHEETS_V4,
  SheetsError,
  batchGetRanges,
  batchRead,
  columnLetter,
  googleFetch,
  gridCells,
  listAppSpreadsheets,
  quotedSheet,
  readValues,
  spreadsheetMeta,
  writeRanges,
} from "@/lib/sheets/google-sheets-client";
import { headersCover } from "@/lib/sheets/google-tab-headers";

export {
  SheetsError,
  applyTabColumnNumberFormat,
  batchRead,
  columnLetter,
  listAppSpreadsheets,
  quotedSheet,
  readOwner,
  readSpreadsheetTitle,
  renameSpreadsheet,
  spreadsheetFileLive,
  trashSpreadsheet,
} from "@/lib/sheets/google-sheets-client";
import {
  PURCHASE_TABS,
  ensureKindTabs,
  findKindSpreadsheet,
  flushGrids,
  prepareCompaniesTab,
  prepareKindWorkbookUnlocked,
  prepareWorkbook,
  tableRows,
  toGrid,
} from "@/lib/sheets/google-workbook-core";

export {
  ISSUED_SALES_SYNC_TABS,
  PURCHASE_TABS,
  healKindSpreadsheetMarks,
  listKindMarkedSpreadsheetFiles,
  listKindSpreadsheetPickCandidates,
  stampKindSpreadsheet,
} from "@/lib/sheets/google-workbook-core";
export { migrateWorkbookIdentifierDigits } from "@/lib/sheets/migrate-identifier-digits";
export { migrateWorkbookThaiAddresses } from "@/lib/sheets/migrate-thai-addresses";
export {
  migrateAllAppSpreadsheetsColumnOrder,
  migrateSpreadsheetColumnOrder,
  migrateWorkbookColumnOrder,
} from "@/lib/sheets/migrate-column-order";
export { removeThaiLabelRowsFromSpreadsheet } from "@/lib/sheets/remove-thai-label-rows";
export { readHistoryTables } from "@/lib/sheets/google-history";
export {
  readPoCatalog,
  type PoCatalogCustomer,
  type PoCatalogItem,
  type PoCatalogSupplier,
} from "@/lib/sheets/google-po-catalog";
export { readPurchasePoRows, type PurchasePoRow } from "@/lib/sheets/google-purchase-rows";
export { spreadsheetMatchesIssuedKindSchema } from "@/lib/sheets/google-issued-kind-schema";

const SHEETS = SHEETS_V4;
const DRIVE = DRIVE_V3;

/** First rows of one tab. Read-only; used to skip a Thai label row on import. */
export async function readSheetPrefix(
  token: string,
  spreadsheetId: string,
  tab: string,
  rows = 2,
): Promise<string[][]> {
  const data = await googleFetch<{ values?: unknown[][] }>(
    token,
    `${SHEETS}/${spreadsheetId}/values/${encodeURIComponent(`${quotedSheet(tab)}!1:${rows}`)}`,
  );
  return gridCells(data.values);
}

/** True when the workbook already has the app tabs and headers. Does not write. */
export async function spreadsheetMatchesAppSchema(token: string, spreadsheetId: string): Promise<boolean> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const titles = meta.sheets.map((sheet) => sheet.title).filter(Boolean);
  if (!REQUIRED_TABS.every((tab) => titles.includes(tab.title))) return false;
  const grids = await batchGetRanges(
    token,
    spreadsheetId,
    REQUIRED_TABS.map((tab) => `${quotedSheet(tab.title)}!1:1`),
  );
  const tabs = REQUIRED_TABS.map((tab, index) => ({
    title: tab.title,
    headers: grids[index]?.[0] ?? [],
  }));
  return gridsMatchAppSchema(tabs);
}

/** First row only of every tab — for import column mapping, never heals the workbook. */
export async function readSpreadsheetHeaderRows(
  token: string,
  spreadsheetId: string,
): Promise<{ title: string; tabs: { title: string; headers: string[] }[] }> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const titles = meta.sheets.map((sheet) => sheet.title).filter(Boolean);
  if (titles.length === 0) return { title: meta.title, tabs: [] };
  const grids = await batchGetRanges(
    token,
    spreadsheetId,
    titles.map((title) => `${quotedSheet(title)}!1:1`),
  );
  return {
    title: meta.title,
    tabs: titles.map((title, index) => ({
      title,
      headers: grids[index]?.[0] ?? [],
    })),
  };
}

/**
 * Read only the mapped columns for a row window (1-based inclusive rows).
 * Returns one array per data row, cells ordered like `columnIndexes`.
 */
export async function readSpreadsheetColumnChunk(
  token: string,
  spreadsheetId: string,
  tab: string,
  columnIndexes: number[],
  startRow: number,
  endRow: number,
): Promise<string[][]> {
  if (columnIndexes.length === 0 || endRow < startRow) return [];
  const grids = await batchGetRanges(
    token,
    spreadsheetId,
    columnIndexes.map((index) => {
      const letter = columnLetter(index);
      return `${quotedSheet(tab)}!${letter}${startRow}:${letter}${endRow}`;
    }),
  );
  const columns = grids.map((grid) => grid.map((row) => row[0] ?? ""));
  const height = Math.max(0, ...columns.map((column) => column.length), endRow - startRow + 1);
  const rows: string[][] = [];
  for (let row = 0; row < height; row += 1) {
    const cells = columns.map((column) => column[row] ?? "");
    if (cells.every((cell) => !cell.trim())) continue;
    rows.push(cells);
  }
  return rows;
}

type SheetsValueInputOption = "RAW" | "USER_ENTERED";

export { uniqueSheetTitle };

/** ชื่อชีตที่ยังอยู่ใน Drive (ไม่รวมถังขยะ) — ใช้ตัดสินเลขกำกับ */
export async function activeSpreadsheetTitleNames(token: string): Promise<string[]> {
  return (await listAppSpreadsheets(token, false)).map((file) => file.title);
}

export async function listSpreadsheetTitles(token: string, nameContains: string): Promise<string[]> {
  const titles: string[] = [];
  let pageToken = "";
  const escaped = nameContains.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  for (let page = 0; page < 5; page += 1) {
    const params = new URLSearchParams({
      q: `mimeType='application/vnd.google-apps.spreadsheet' and trashed=false and name contains '${escaped}'`,
      fields: "nextPageToken,files(name)",
      pageSize: "100",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const data = await googleFetch<{ files?: { name?: string }[]; nextPageToken?: string }>(
      token,
      `${DRIVE}?${params.toString()}`,
    );
    for (const file of data.files ?? []) {
      if (file.name) titles.push(file.name);
    }
    pageToken = data.nextPageToken ?? "";
    if (!pageToken) break;
  }
  return titles;
}

export async function healSpreadsheet(token: string, spreadsheetId: string): Promise<{
  title: string;
  createdTabs: string[];
  addedHeaders: number;
}> {
  const prepared = await prepareWorkbook(token, spreadsheetId, true);
  return { title: prepared.title, createdTabs: prepared.createdTabs, addedHeaders: prepared.addedHeaders };
}

export async function createSpreadsheet(token: string, title: string): Promise<{ spreadsheetId: string; title: string }> {
  const tabs = requiredTabsInDisplayOrder();
  const created = await googleFetch<{ spreadsheetId?: string; properties?: { title?: string } }>(token, SHEETS, {
    method: "POST",
    body: JSON.stringify({
      properties: { title },
      sheets: tabs.map((tab) => ({ properties: { title: tab.title } })),
    }),
  });
  if (!created.spreadsheetId) throw new SheetsError(502);
  const writes = tabs.map((tab) => ({
    range: `${quotedSheet(tab.title)}!A1`,
    values: headerRowsForSchema(tab.headers),
  }));
  await writeRanges(token, created.spreadsheetId, writes);
  return { spreadsheetId: created.spreadsheetId, title: created.properties?.title ?? title };
}

export interface DocumentWriteResult {
  docId: string;
  ok: boolean;
  status?: number;
  unchanged?: boolean;
}


const COMPANY_SYNC_TABS = [TAB_NAMES.companies] as const;
const SUPPLIER_SYNC_TABS = [TAB_NAMES.suppliers] as const;


export async function syncCompanyRecords(
  token: string,
  spreadsheetId: string,
  companyRows: Record<string, string>[],
  options?: { replace?: boolean },
): Promise<{ ok: boolean; status?: number }> {
  const prepared = await prepareCompaniesTab(token, spreadsheetId);
  const before = cloneGrids(prepared.grids);
  if (options?.replace) {
    replaceCompanies(prepared.grids, companyRows);
  } else {
    if (companyRows.length === 0) return { ok: true };
    applyCompanies(prepared.grids, companyRows);
  }
  if (sameSupplierOrCompanyGrids(before, prepared.grids, COMPANY_SYNC_TABS)) return { ok: true };
  await flushGrids(token, spreadsheetId, prepared.sheetIds, before, prepared.grids, COMPANY_SYNC_TABS);
  return { ok: true };
}

/** ตัดแถวซ้ำทุกแท็บมาตรฐาน + แท็บ Project บนชีตที่เชื่อม */
export async function repairWorkbookDuplicates(
  token: string,
  spreadsheetId: string,
): Promise<{ ok: boolean; report: Record<string, number>; status?: number }> {
  const prepared = await prepareWorkbook(token, spreadsheetId, true);
  const before = cloneGrids(prepared.grids);
  const projectTabs = Object.keys(prepared.grids).filter(isProjectCostTab);
  const report = repairAllGrids(prepared.grids, projectTabs);
  if (Object.keys(report).length === 0) {
    return { ok: true, report };
  }
  const touched = Object.keys(report);
  await flushGrids(token, spreadsheetId, prepared.sheetIds, before, prepared.grids, touched);
  return { ok: true, report };
}

export async function syncSupplierRecords(
  token: string,
  spreadsheetId: string,
  supplierRows: Record<string, string>[],
): Promise<{ ok: boolean; status?: number; unchanged?: boolean }> {
  if (supplierRows.length === 0) return { ok: true };
  const prepared = await prepareWorkbook(token, spreadsheetId, true);
  const before = cloneGrids(prepared.grids);
  applySupplierRecords(prepared.grids, supplierRows);
  if (sameSupplierOrCompanyGrids(before, prepared.grids, SUPPLIER_SYNC_TABS)) return { ok: true, unchanged: true };
  await flushGrids(token, spreadsheetId, prepared.sheetIds, before, prepared.grids, SUPPLIER_SYNC_TABS);
  return { ok: true };
}

function gridObjects(grid: TabGrid | undefined): Record<string, string>[] {
  const headers = grid?.headers ?? [];
  return (grid?.rows ?? []).map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""])));
}

function matchesSavedQuote(grids: Record<string, TabGrid>, records: SyncRecords): boolean {
  const docId = records.quote.doc_id ?? "";
  const key = quoteBusinessKey(records.quote, records.lines, records.payments ?? []);
  const quotes = gridObjects(grids[TAB_NAMES.quotes]);
  const lines = gridObjects(grids[TAB_NAMES.lines]);
  const banks = gridObjects(grids[TAB_NAMES.banks]);
  return quotes.some((quote) => {
    if (!quote.doc_id || quote.doc_id === docId) return false;
    const docLines = lines.filter((line) => line.doc_id === quote.doc_id);
    const docBanks = banks.filter((row) => row.doc_id === quote.doc_id);
    return quoteBusinessKey(quote, docLines, docBanks) === key;
  });
}

function sameSupplierOrCompanyGrids(
  left: Record<string, TabGrid>,
  right: Record<string, TabGrid>,
  tabs: readonly string[],
): boolean {
  for (const tab of tabs) {
    if (!sameRows(left[tab]?.rows ?? [], right[tab]?.rows ?? [])) return false;
  }
  return true;
}

export async function syncRecords(
  token: string,
  spreadsheetId: string,
  documents: SyncRecords[],
  createdBy: string,
): Promise<DocumentWriteResult[]> {
  const prepared = await prepareWorkbook(token, spreadsheetId, true);
  const before = cloneGrids(prepared.grids);
  const results: DocumentWriteResult[] = [];
  for (const records of documents) {
    const docId = records.quote.doc_id ?? "";
    if (matchesSavedQuote(prepared.grids, records)) {
      results.push({ docId, ok: true, unchanged: true });
      continue;
    }
    const applied = applyDocument(prepared.grids, records, createdBy);
    results.push({
      docId: records.quote.doc_id ?? "",
      ok: applied.ok,
      status: applied.ok ? undefined : applied.status,
    });
  }
  if (results.some((result) => result.ok)) {
    await flushGrids(token, spreadsheetId, prepared.sheetIds, before, prepared.grids);
  }
  return results;
}

export async function upsertDocument(
  token: string,
  spreadsheetId: string,
  records: SyncRecords,
  createdBy: string,
): Promise<void> {
  const [result] = await syncRecords(token, spreadsheetId, [records], createdBy);
  if (!result?.ok) throw new SheetsError(result?.status ?? 502);
}

export async function recordPurchase(
  token: string,
  spreadsheetId: string,
  options: {
    sourceDocId: string;
    createdBy: string;
    purchasedAt: string;
    itemRowIds?: string[] | null;
    qtyByItemRowId?: Record<string, string>;
    includeVat?: boolean;
    poNumber?: string;
    folderUrl?: string;
    note?: string;
  },
): Promise<{ purchaseId: string; unchanged: boolean; scope: string; lineCount: number }> {
  const prepared = await prepareWorkbook(token, spreadsheetId, true);
  const before = cloneGrids(prepared.grids);
  const purchaseId = crypto.randomUUID();
  const applied = applyPurchase(prepared.grids, {
    purchaseId,
    createdBy: options.createdBy,
    purchasedAt: options.purchasedAt,
    now: new Date().toISOString(),
    sourceDocId: options.sourceDocId,
    itemRowIds: options.itemRowIds,
    qtyByItemRowId: options.qtyByItemRowId,
    includeVat: options.includeVat,
    poNumber: options.poNumber,
    folderUrl: options.folderUrl,
    note: options.note,
  });
  if (!applied.ok) {
    const error = new Error(applied.error) as Error & { status: number };
    error.status = applied.status;
    throw error;
  }
  if (!applied.unchanged) {
    await flushGrids(token, spreadsheetId, prepared.sheetIds, before, prepared.grids, PURCHASE_TABS);
  }
  return {
    purchaseId: applied.purchaseId,
    unchanged: Boolean(applied.unchanged),
    scope: applied.scope,
    lineCount: applied.lineCount,
  };
}

export async function revertPurchaseRecord(
  token: string,
  spreadsheetId: string,
  options: { purchaseId: string; createdBy: string },
): Promise<{ lineCount: number }> {
  const prepared = await prepareWorkbook(token, spreadsheetId, true);
  const before = cloneGrids(prepared.grids);
  const applied = revertPurchase(prepared.grids, options);
  if (!applied.ok) {
    const error = new Error(applied.error) as Error & { status: number };
    error.status = applied.status;
    throw error;
  }
  await flushGrids(token, spreadsheetId, prepared.sheetIds, before, prepared.grids, PURCHASE_TABS);
  return { lineCount: applied.lineCount };
}

export async function recordWholeDocPurchase(
  token: string,
  spreadsheetId: string,
  options: { sourceDocId: string; createdBy: string; purchasedAt: string; note?: string },
): Promise<{ purchaseId: string; unchanged: boolean; scope: string; lineCount: number }> {
  return recordPurchase(token, spreadsheetId, { ...options, itemRowIds: null });
}

export async function listPurchasedSourceDocIds(
  token: string,
  spreadsheetId: string,
  createdBy: string,
): Promise<string[]> {
  const prepared = await prepareWorkbook(token, spreadsheetId);
  return listWholeDocPurchasedSourceIds(prepared.grids[TAB_NAMES.purchases], createdBy);
}

/** Presence on the home screen. A healthy workbook reads two tabs; heal only when headers are missing. */
async function readPurchaseGrids(
  token: string,
  spreadsheetId: string,
): Promise<{ purchases: TabGrid; purchaseLines: TabGrid }> {
  try {
    const values = await batchRead(token, spreadsheetId, [TAB_NAMES.purchases, TAB_NAMES.purchaseLines]);
    const purchaseValues = values.get(TAB_NAMES.purchases) ?? [];
    const lineValues = values.get(TAB_NAMES.purchaseLines) ?? [];
    if (
      headersCover(TAB_NAMES.purchases, purchaseValues[0] ?? []) &&
      headersCover(TAB_NAMES.purchaseLines, lineValues[0] ?? [])
    ) {
      return {
        purchases: toGrid(purchaseValues, tabHeaders(TAB_NAMES.purchases)),
        purchaseLines: toGrid(lineValues, tabHeaders(TAB_NAMES.purchaseLines)),
      };
    }
  } catch (error) {
    if (!(error instanceof SheetsError) || (error.status !== 400 && error.status !== 404)) throw error;
  }
  const prepared = await prepareWorkbook(token, spreadsheetId);
  return {
    purchases: prepared.grids[TAB_NAMES.purchases] ?? { headers: [...tabHeaders(TAB_NAMES.purchases)], rows: [] },
    purchaseLines: prepared.grids[TAB_NAMES.purchaseLines] ?? {
      headers: [...tabHeaders(TAB_NAMES.purchaseLines)],
      rows: [],
    },
  };
}

function tabHeaders(title: string): readonly string[] {
  return REQUIRED_TABS.find((tab) => tab.title === title)?.headers ?? [];
}

export async function listPurchasePresence(
  token: string,
  spreadsheetId: string,
  createdBy: string,
): Promise<{ purchasedSourceDocIds: string[]; purchasedLineKeys: string[]; purchasedItemIdsByDoc: Record<string, string[]> }> {
  const { purchases, purchaseLines } = await readPurchaseGrids(token, spreadsheetId);
  const purchasedSourceDocIds = listWholeDocPurchasedSourceIds(purchases, createdBy);
  const purchasedLineKeys = listPurchasedLineKeys(purchaseLines, purchases, createdBy);
  const purchasedItemIdsByDoc: Record<string, string[]> = {};
  for (const key of purchasedLineKeys) {
    const split = key.indexOf(":");
    if (split <= 0) continue;
    const docId = key.slice(0, split);
    const itemId = key.slice(split + 1);
    const list = purchasedItemIdsByDoc[docId] ?? [];
    list.push(itemId);
    purchasedItemIdsByDoc[docId] = list;
  }
  for (const docId of purchasedSourceDocIds) {
    if (!purchasedItemIdsByDoc[docId]) {
      purchasedItemIdsByDoc[docId] = listPurchasedItemRowIds(purchaseLines, purchases, createdBy, docId);
    }
  }
  return { purchasedSourceDocIds, purchasedLineKeys, purchasedItemIdsByDoc };
}

export async function readTable(token: string, spreadsheetId: string, tab: string): Promise<Record<string, string>[]> {
  return tableRows(await readValues(token, spreadsheetId, tab));
}

/** One metadata read plus one batch of the named tabs. */
export async function readTables(
  token: string,
  spreadsheetId: string,
  tabs: string[],
): Promise<{ title: string; tables: Record<string, string>[][] }> {
  const [meta, values] = await Promise.all([
    spreadsheetMeta(token, spreadsheetId),
    batchRead(token, spreadsheetId, tabs),
  ]);
  return {
    title: meta.title,
    tables: tabs.map((tab) => tableRows(values.get(tab) ?? [])),
  };
}

const DELETE_DOC_TABS = [
  TAB_NAMES.quotes,
  TAB_NAMES.lines,
  TAB_NAMES.suppliers,
  TAB_NAMES.customers,
  TAB_NAMES.history,
  TAB_NAMES.banks,
  TAB_NAMES.purchases,
  TAB_NAMES.purchaseLines,
  issuedDocTabTitle("po") ?? "po_documents",
  issuedDocLineTabTitle("po") ?? "po_document_lines",
] as const;

export type DeleteOwnedDocumentsResult = {
  removed: number;
  snapshot: SheetDeleteSnapshot | null;
};

export async function deleteOwnedDocuments(
  token: string,
  spreadsheetId: string,
  docIds: string[],
  createdBy: string,
): Promise<DeleteOwnedDocumentsResult> {
  let removed = 0;
  let snapshot: SheetDeleteSnapshot | null = null;
  for (let pass = 0; pass < 2; pass += 1) {
    const meta = await spreadsheetMeta(token, spreadsheetId);
    const existing = new Set(meta.sheets.map((sheet) => sheet.title));
    const titles = DELETE_DOC_TABS.filter((title) => existing.has(title));
    if (titles.length === 0) break;
    const grids = await batchRead(token, spreadsheetId, titles);
    const sheets = Object.fromEntries(titles.map((title) => [title, grids.get(title) ?? []]));
    const plan = planOwnedRemoval(sheets, docIds, createdBy);
    if (plan.removed === 0) break;
    removed = plan.removed;
    if (!snapshot) {
      const tabs = snapshotRowsForDeletion(sheets, plan.indexes);
      const purchaseFolderIds = plan.purchaseFolderUrls
        .map((url) => driveFolderIdFromUrl(url))
        .filter((id): id is string => Boolean(id));
      snapshot = {
        docIds: [...new Set(docIds.filter(Boolean))],
        tabs,
        purchaseFolderIds,
      };
    }
    const requests: {
      deleteDimension: { range: { sheetId: number; dimension: "ROWS"; startIndex: number; endIndex: number } };
    }[] = [];
    for (const [tab, indexes] of Object.entries(plan.indexes)) {
      const sheetId = meta.sheets.find((sheet) => sheet.title === tab)?.sheetId;
      if (sheetId == null) continue;
      for (const index of indexes) {
        requests.push({
          deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: index, endIndex: index + 1 } },
        });
      }
    }
    if (requests.length === 0) break;
    await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({ requests }),
    });
    for (const url of plan.purchaseFolderUrls) {
      const folderId = driveFolderIdFromUrl(url);
      if (!folderId) continue;
      await trashDriveFolder(token, folderId).catch(() => undefined);
    }
  }
  if (snapshot) await removeDeletedPosFromKindSheet(token, spreadsheetId, snapshot, createdBy);
  return { removed, snapshot };
}

/** ยกเลิกบันทึกใบเสนอราคาแล้วต้องลบแถว PO ชุดเดียวกันบนชีตชนิดใบสั่งซื้อ */
async function removeDeletedPosFromKindSheet(
  token: string,
  mainSpreadsheetId: string,
  snapshot: SheetDeleteSnapshot,
  createdBy: string,
): Promise<void> {
  const poRows = snapshot.tabs.po_documents ?? [];
  if (poRows.length === 0) return;
  const kindSheetId = await findKindSpreadsheet(token, "po");
  if (!kindSheetId || kindSheetId === mainSpreadsheetId) return;
  const prepared = await prepareKindWorkbookUnlocked(token, kindSheetId, "po");
  const before = cloneGrids(prepared.grids);
  let touched = false;
  for (const row of poRows) {
    const removed = removeIssuedSalesDoc(prepared.grids, {
      docId: (row.doc_id ?? "").trim() || undefined,
      docNumber: (row.doc_number ?? "").trim() || undefined,
      kind: "po",
      createdBy,
    });
    if (removed.ok) touched = true;
  }
  if (!touched) return;
  await flushGrids(token, kindSheetId, prepared.sheetIds, before, prepared.grids, [
    "po_documents",
    "po_document_lines",
  ]);
}

export type RestoreOwnedDocumentsResult = { driveMissed: number };

export async function restoreOwnedDocuments(
  token: string,
  spreadsheetId: string,
  snapshot: SheetDeleteSnapshot,
  driveFileIds: string[],
): Promise<RestoreOwnedDocumentsResult> {
  const quotes = await readTable(token, spreadsheetId, TAB_NAMES.quotes);
  const present = new Set(quotes.map((row) => (row.doc_id ?? "").trim()).filter(Boolean));
  const clash = snapshot.docIds.filter((id) => present.has(id));
  if (clash.length > 0) {
    throw new SheetsError(409);
  }

  await ensureWorkbookTabs(token, spreadsheetId, Object.keys(snapshot.tabs));
  for (const [tab, records] of Object.entries(snapshot.tabs)) {
    if (records.length === 0) continue;
    const existing = await readValues(token, spreadsheetId, tab);
    const headers = existing[0] ?? [];
    if (!headers.length) continue;
    const present = restoredRowKeys(tab, tableRows(existing));
    const missing = present
      ? records.filter((record) => {
          const key = restoredSheetRowKey(tab, record);
          return !key || !present.has(key);
        })
      : records;
    if (missing.length === 0) continue;
    const matrix = missing.map((record) => headers.map((header) => record[header] ?? ""));
    await appendTabValues(token, spreadsheetId, tab, matrix);
  }

  await restoreIssuedKindSnapshot(token, spreadsheetId, snapshot);

  let driveMissed = 0;
  for (const fileId of driveFileIds) {
    try {
      await untrashDriveFile(token, fileId);
    } catch {
      driveMissed += 1;
    }
  }
  for (const folderId of snapshot.purchaseFolderIds) {
    try {
      await untrashDriveFolder(token, folderId);
    } catch {
      driveMissed += 1;
    }
  }
  return { driveMissed };
}

function restoredRowKeys(tab: string, rows: Record<string, string>[]): Set<string> | null {
  const issued = ISSUED_DOC_KINDS.some(
    (kind) => tab === issuedDocTabTitle(kind) || tab === issuedDocLineTabTitle(kind),
  );
  if (!issued && tab !== TAB_NAMES.purchases && tab !== TAB_NAMES.purchaseLines) return null;
  return new Set(rows.map((row) => restoredSheetRowKey(tab, row)).filter(Boolean));
}

async function restoreIssuedKindSnapshot(
  token: string,
  mainSpreadsheetId: string,
  snapshot: SheetDeleteSnapshot,
): Promise<void> {
  let kind = "";
  for (const issuedKind of ISSUED_DOC_KINDS) {
    const tab = issuedDocTabTitle(issuedKind);
    if (tab && (snapshot.tabs[tab]?.length ?? 0) > 0) {
      kind = (snapshot.tabs[tab]?.[0]?.doc_kind ?? issuedKind).trim() || issuedKind;
      break;
    }
  }
  if (!kind) return;
  const kindSheetId = await findKindSpreadsheet(token, kind);
  if (!kindSheetId || kindSheetId === mainSpreadsheetId) return;
  const docTab = issuedDocTabTitle(kind);
  const lineTab = issuedDocLineTabTitle(kind);
  if (!docTab || !lineTab) return;
  await ensureKindTabs(token, kindSheetId, docTab, lineTab);
  for (const tab of [docTab, lineTab]) {
    const records = snapshot.tabs[tab] ?? [];
    if (records.length === 0) continue;
    const existing = await readValues(token, kindSheetId, tab);
    const headers = existing[0] ?? [];
    if (!headers.length) continue;
    const present = new Set(tableRows(existing).map((row) => restoredSheetRowKey(tab, row)).filter(Boolean));
    const missing = records.filter((record) => {
      const key = restoredSheetRowKey(tab, record);
      return !key || !present.has(key);
    });
    if (missing.length === 0) continue;
    await appendTabValues(
      token,
      kindSheetId,
      tab,
      missing.map((record) => headers.map((header) => record[header] ?? "")),
    );
  }
}

export async function listWorkbookTabTitles(token: string, spreadsheetId: string): Promise<string[]> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  return meta.sheets.map((sheet) => sheet.title).filter(Boolean);
}

export async function readTabValues(token: string, spreadsheetId: string, tab: string): Promise<string[][]> {
  return readValues(token, spreadsheetId, tab);
}

export async function appendTabValues(
  token: string,
  spreadsheetId: string,
  tab: string,
  rows: string[][],
  valueInputOption: SheetsValueInputOption = "RAW",
): Promise<void> {
  if (rows.length === 0) return;
  const existing = await readValues(token, spreadsheetId, tab);
  const start = existing.length === 0 ? 1 : existing.length + 1;
  const endRow = start + rows.length - 1;
  const width = Math.max(...rows.map((row) => row.length), 1);
  await writeRanges(
    token,
    spreadsheetId,
    [
      {
        range: `${quotedSheet(tab)}!A${start}:${columnLetter(width)}${endRow}`,
        values: rows,
      },
    ],
    valueInputOption,
  );
}

export async function ensureWorkbookTabs(token: string, spreadsheetId: string, titles: string[]): Promise<void> {
  const wanted = [...new Set(titles.map((title) => title.trim()).filter(Boolean))];
  if (wanted.length === 0) return;
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const present = new Set(meta.sheets.map((sheet) => sheet.title));
  const missing = wanted.filter((title) => !present.has(title));
  if (missing.length === 0) return;
  await googleFetch<{ replies?: { addSheet?: { properties?: { title?: string } } }[] }>(
    token,
    `${SHEETS}/${spreadsheetId}:batchUpdate`,
    {
      method: "POST",
      body: JSON.stringify({
        requests: missing.map((title) => ({ addSheet: { properties: { title } } })),
      }),
    },
  );
}

export async function writeTabHeaderRow(
  token: string,
  spreadsheetId: string,
  tab: string,
  headers: readonly string[],
  overwrite = false,
): Promise<void> {
  const existing = overwrite ? [] : await readValues(token, spreadsheetId, tab);
  const hasHeader = (existing[0] ?? []).some((cell) => cell.trim() !== "");
  if (hasHeader) return;
  await writeRanges(token, spreadsheetId, [
    { range: `${quotedSheet(tab)}!A1`, values: [headers.slice()] },
  ]);
}

export async function replaceTabGrid(
  token: string,
  spreadsheetId: string,
  tab: string,
  rows: string[][],
  valueInputOption: SheetsValueInputOption = "RAW",
): Promise<void> {
  if (rows.length === 0) return;
  const width = Math.max(...rows.map((row) => row.length), 1);
  const existing = await readValues(token, spreadsheetId, tab);
  await writeRanges(
    token,
    spreadsheetId,
    [
      {
        range: `${quotedSheet(tab)}!A1:${columnLetter(width)}${rows.length}`,
        values: rows,
      },
    ],
    valueInputOption,
  );
  if (existing.length > rows.length) {
    const blank = Array.from({ length: width }, () => "");
    const clear = Array.from({ length: existing.length - rows.length }, () => [...blank]);
    await writeRanges(token, spreadsheetId, [
      {
        range: `${quotedSheet(tab)}!A${rows.length + 1}:${columnLetter(width)}${existing.length}`,
        values: clear,
      },
    ]);
  }
}

export async function renameWorkbookTab(
  token: string,
  spreadsheetId: string,
  from: string,
  to: string,
): Promise<void> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const sheet = meta.sheets.find((entry) => entry.title === from);
  if (!sheet) throw new SheetsError(400);
  await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: [{ updateSheetProperties: { properties: { sheetId: sheet.sheetId, title: to }, fields: "title" } }],
    }),
  });
}

export async function deleteWorkbookTabs(
  token: string,
  spreadsheetId: string,
  tabTitles: string[],
): Promise<void> {
  const wanted = new Set(tabTitles.map((title) => title.trim()).filter(Boolean));
  if (wanted.size === 0) return;
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const sheetIds = meta.sheets.filter((sheet) => wanted.has(sheet.title)).map((sheet) => sheet.sheetId);
  if (sheetIds.length === 0) return;
  // Google ห้ามลบแผ่นงานทั้งหมด — เหลือแท็บว่างไว้ก่อนเมื่อจะลบแท็บสุดท้าย
  if (sheetIds.length === meta.sheets.length) {
    const taken = new Set(meta.sheets.map((sheet) => sheet.title));
    let spare = "ชีตว่าง";
    for (let n = 2; taken.has(spare) || wanted.has(spare); n += 1) spare = `ชีตว่าง ${n}`;
    await ensureWorkbookTabs(token, spreadsheetId, [spare]);
  }
  await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: sheetIds.map((sheetId) => ({ deleteSheet: { sheetId } })),
    }),
  });
}

