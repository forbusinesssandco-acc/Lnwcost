import { headerRowsForSchema } from "@/lib/sheets/sheet-header-rows";
import { isProjectCostTab } from "@/constants/projects";
import { requiredTabsInDisplayOrder } from "@/constants/sheet-labels";
import { ISSUED_DOC_KINDS, REQUIRED_TABS, TAB_NAMES } from "@/constants/sheets";
import {
  allIssuedDocumentTabTitles,
  gridsMatchIssuedKindSchema,
  issuedDocLineTabTitle,
  issuedDocTabTitle,
} from "@/lib/sheets/issued-doc-tabs";
import type { IssuedDocKind } from "@/constants/sheets";
import { contactPersonOnly } from "@/lib/parties/seller-from-draft";
import { uniqueSheetTitle } from "@/lib/sheet-title";
import { gridsMatchAppSchema } from "@/lib/sheets/heal";
import {
  applyCompanies,
  repairAllGrids,
  applyDocument,
  applySupplierRecords,
  cloneGrids,
  planOwnedRemoval,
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
import { matchesCompany } from "@/lib/companies/own-party";
import {
  companyIdentitiesFromRows,
  filterOwnCompaniesFromVendors,
} from "@/lib/parties/catalog-vendors";
import { quoteBusinessKey } from "@/lib/quote-data-key";
import {
  driveFolderIdFromUrl,
  trashDriveFolder,
  untrashDriveFile,
  untrashDriveFolder,
} from "@/lib/drive/files";
import { tokenKey } from "@/lib/sheets/quota";
import type { SyncRecords } from "@/lib/sheets/rows";
import { issuedSalesDocTableRows } from "@/lib/sheets/issued-sales-table";
import {
  DRIVE_V3,
  HISTORY_CACHE_MS,
  SHEETS_V4,
  SheetsError,
  batchGetRanges,
  batchRead,
  catalogEpoch,
  columnLetter,
  googleFetch,
  gridCells,
  historyCache,
  historyEpoch,
  historyInflight,
  listAppSpreadsheets,
  quotedSheet,
  readOwner,
  readValues,
  spreadsheetMeta,
  writeRanges,
  type HistoryScope,
  type HistoryTables,
} from "@/lib/sheets/google-sheets-client";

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
export { removeThaiLabelRowsFromSpreadsheet } from "@/lib/sheets/remove-thai-label-rows";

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

/** แท็บหัวใบ+รายการของชนิดนั้นมีคอลัมน์ครบ — ไม่ heal */
export async function spreadsheetMatchesIssuedKindSchema(
  token: string,
  spreadsheetId: string,
  kind: IssuedDocKind,
): Promise<boolean> {
  const docTitle = issuedDocTabTitle(kind);
  const lineTitle = issuedDocLineTabTitle(kind);
  if (!docTitle || !lineTitle) return false;
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const titles = new Set(meta.sheets.map((sheet) => sheet.title));
  if (!titles.has(docTitle) || !titles.has(lineTitle)) return false;
  const grids = await batchGetRanges(token, spreadsheetId, [
    `${quotedSheet(docTitle)}!1:1`,
    `${quotedSheet(lineTitle)}!1:1`,
  ]);
  return gridsMatchIssuedKindSchema(
    [
      { title: docTitle, headers: grids[0]?.[0] ?? [] },
      { title: lineTitle, headers: grids[1]?.[0] ?? [] },
    ],
    kind,
  );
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

const QUOTE_DOC_ID = "doc_id";

/** Home presence only needs document ids. Column A stays doc_id because heals append headers. */
async function readQuoteDocIdColumn(token: string, spreadsheetId: string): Promise<string[][] | null> {
  try {
    const grids = await batchGetRanges(token, spreadsheetId, [`${quotedSheet(TAB_NAMES.quotes)}!A:A`]);
    return grids[0] ?? [];
  } catch (error) {
    if (error instanceof SheetsError && (error.status === 400 || error.status === 404)) return null;
    throw error;
  }
}


type SheetsValueInputOption = "RAW" | "USER_ENTERED";


function rowsFromGrid(grid: TabGrid | undefined): Record<string, string>[] {
  if (!grid) return [];
  return tableRows([grid.headers, ...grid.rows]);
}

function headersCover(title: string, headerRow: string[]): boolean {
  const required = REQUIRED_TABS.find((tab) => tab.title === title);
  if (!required) return false;
  const present = new Set(headerRow);
  return required.headers.every((header) => present.has(header));
}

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
): Promise<{ ok: boolean; status?: number }> {
  if (companyRows.length === 0) return { ok: true };
  const prepared = await prepareCompaniesTab(token, spreadsheetId);
  const before = cloneGrids(prepared.grids);
  applyCompanies(prepared.grids, companyRows);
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

function historyCacheKey(token: string, spreadsheetId: string, scope: HistoryScope): string {
  return `${tokenKey(token)}:${spreadsheetId}:${scope}`;
}

async function healedHistory(
  token: string,
  spreadsheetId: string,
  ownerEmail: string,
  scope: HistoryScope,
): Promise<HistoryTables> {
  const prepared = await prepareWorkbook(token, spreadsheetId);
  return {
    title: prepared.title,
    ownerEmail,
    quotes: rowsFromGrid(prepared.grids[TAB_NAMES.quotes]),
    suppliers: scope === "ids" ? [] : rowsFromGrid(prepared.grids[TAB_NAMES.suppliers]),
  };
}

function quotesFromDocIdColumn(column: string[][]): HistoryTables | null {
  if ((column[0]?.[0] ?? "").trim() !== QUOTE_DOC_ID) return null;
  const quotes = column.slice(1).flatMap((row) => {
    const docId = (row[0] ?? "").trim();
    return docId ? [{ doc_id: docId }] : [];
  });
  return { title: "", ownerEmail: "", quotes, suppliers: [] };
}

async function loadHistoryTables(token: string, spreadsheetId: string, scope: HistoryScope): Promise<HistoryTables> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const titles = new Set(meta.sheets.map((sheet) => sheet.title));
  const schemaReady = REQUIRED_TABS.every((tab) => titles.has(tab.title));
  if (!schemaReady) {
    const ownerEmail = scope === "ids" ? "" : await readOwner(token, spreadsheetId);
    return healedHistory(token, spreadsheetId, ownerEmail, scope);
  }
  if (scope === "ids") {
    const column = await readQuoteDocIdColumn(token, spreadsheetId);
    const fromColumn = column ? quotesFromDocIdColumn(column) : null;
    if (fromColumn) {
      return { ...fromColumn, title: meta.title };
    }
  }
  const wanted = scope === "ids" ? [TAB_NAMES.quotes] : [TAB_NAMES.quotes, TAB_NAMES.suppliers];
  const valuesTask = batchRead(token, spreadsheetId, wanted).then(
    (values) => ({ ok: true as const, values }),
    (error: unknown) => ({ ok: false as const, error }),
  );
  const [ownerEmail, valuesResult] = await Promise.all([
    scope === "ids" ? Promise.resolve("") : readOwner(token, spreadsheetId),
    valuesTask,
  ]);
  const structureReady =
    scope === "ids" ? titles.has(TAB_NAMES.quotes) : REQUIRED_TABS.every((tab) => titles.has(tab.title));
  const missed =
    !valuesResult.ok &&
    valuesResult.error instanceof SheetsError &&
    (valuesResult.error.status === 400 || valuesResult.error.status === 404);
  if (!valuesResult.ok && !missed && structureReady) throw valuesResult.error;
  if (!structureReady || !valuesResult.ok) return healedHistory(token, spreadsheetId, ownerEmail, scope);
  const headersOk = wanted.every((title) => headersCover(title, valuesResult.values.get(title)?.[0] ?? []));
  if (!headersOk) return healedHistory(token, spreadsheetId, ownerEmail, scope);
  return {
    title: meta.title,
    ownerEmail,
    quotes: tableRows(valuesResult.values.get(TAB_NAMES.quotes) ?? []),
    suppliers: scope === "ids" ? [] : tableRows(valuesResult.values.get(TAB_NAMES.suppliers) ?? []),
  };
}

/**
 * History screens only need quotes and suppliers. A healthy workbook reads those
 * tabs in parallel with metadata, and skips the second read that used to follow a heal.
 * `ids` is the home presence check: one read of the doc_id column.
 */
export function readHistoryTables(
  token: string,
  spreadsheetId: string,
  scope: HistoryScope = "full",
): Promise<HistoryTables> {
  const key = historyCacheKey(token, spreadsheetId, scope);
  const cached = historyCache.get(key);
  if (cached && Date.now() - cached.at < HISTORY_CACHE_MS) return Promise.resolve(cached.value);
  const pending = historyInflight.get(key);
  if (pending) return pending;
  const epoch = historyEpoch.get(key) ?? 0;
  const run = loadHistoryTables(token, spreadsheetId, scope)
    .then((value) => {
      if ((historyEpoch.get(key) ?? 0) === epoch) historyCache.set(key, { at: Date.now(), value });
      return value;
    })
    .finally(() => {
      if (historyInflight.get(key) === run) historyInflight.delete(key);
    });
  historyInflight.set(key, run);
  return run;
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
  return { removed, snapshot };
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
          const key = restoredRowKey(tab, record);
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

function restoredRowKey(tab: string, record: Record<string, string>): string {
  if (tab === TAB_NAMES.purchases || tab === TAB_NAMES.purchaseLines) {
    return (record.purchase_id ?? "").trim();
  }
  return (record.doc_id ?? record.sales_doc_id ?? "").trim();
}

function restoredRowKeys(tab: string, rows: Record<string, string>[]): Set<string> | null {
  const issued = ISSUED_DOC_KINDS.some(
    (kind) => tab === issuedDocTabTitle(kind) || tab === issuedDocLineTabTitle(kind),
  );
  if (!issued && tab !== TAB_NAMES.purchases && tab !== TAB_NAMES.purchaseLines) return null;
  return new Set(rows.map((row) => restoredRowKey(tab, row)).filter(Boolean));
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
    const present = new Set(tableRows(existing).map((row) => restoredRowKey(tab, row)).filter(Boolean));
    const missing = records.filter((record) => {
      const key = restoredRowKey(tab, record);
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

function pickCatalogContact(current: string, ...candidates: string[]): string {
  const kept = contactPersonOnly(current);
  if (kept) return kept;
  for (const raw of candidates) {
    const next = contactPersonOnly(raw);
    if (next) return next;
  }
  return "";
}

export type PoCatalogSupplier = {
  id: string;
  name: string;
  address: string;
  taxId: string;
  phone: string;
  email: string;
  contact: string;
};

export type PoCatalogItem = {
  name: string;
  unit: string;
  unitPrice: string;
  supplierId: string;
  supplierName: string;
  sku?: string;
  spec?: string;
};

export type PoCatalogCustomer = {
  id: string;
  name: string;
  address: string;
  taxId: string;
  phone: string;
  email: string;
  contact: string;
};

type PoCatalogBundle = {
  suppliers: PoCatalogSupplier[];
  items: PoCatalogItem[];
  customers: PoCatalogCustomer[];
};

const CATALOG_CACHE_MS = 20_000;
const catalogCache = new Map<string, { at: number; value: PoCatalogBundle }>();
const catalogInflight = new Map<string, Promise<PoCatalogBundle>>();

function poCatalogCacheKey(token: string, spreadsheetId: string): string {
  return `${tokenKey(token)}:${spreadsheetId}:catalog`;
}

/** Seller and line choices for the purchase-order form. */
export function readPoCatalog(
  token: string,
  spreadsheetId: string,
): Promise<{ suppliers: PoCatalogSupplier[]; items: PoCatalogItem[]; customers: PoCatalogCustomer[] }> {
  const key = poCatalogCacheKey(token, spreadsheetId);
  const cached = catalogCache.get(key);
  if (cached && Date.now() - cached.at < CATALOG_CACHE_MS) return Promise.resolve(cached.value);
  const pending = catalogInflight.get(key);
  if (pending) return pending;
  const epoch = catalogEpoch.get(key) ?? 0;
  const run = loadPoCatalog(token, spreadsheetId)
    .then((value) => {
      if ((catalogEpoch.get(key) ?? 0) === epoch) catalogCache.set(key, { at: Date.now(), value });
      return value;
    })
    .finally(() => {
      if (catalogInflight.get(key) === run) catalogInflight.delete(key);
    });
  catalogInflight.set(key, run);
  return run;
}

async function loadPoCatalog(
  token: string,
  spreadsheetId: string,
): Promise<PoCatalogBundle> {
  const values = await batchRead(token, spreadsheetId, [
    TAB_NAMES.suppliers,
    TAB_NAMES.customers,
    TAB_NAMES.companies,
    ...allIssuedDocumentTabTitles(),
    TAB_NAMES.salesDocs,
    TAB_NAMES.quotes,
    TAB_NAMES.lines,
  ]);
  const suppliers = tableRows(values.get(TAB_NAMES.suppliers) ?? []);
  const customerRows = tableRows(values.get(TAB_NAMES.customers) ?? []);
  const salesDocs = issuedSalesDocTableRows(values);
  const companyRows = tableRows(values.get(TAB_NAMES.companies) ?? []);
  const quotes = tableRows(values.get(TAB_NAMES.quotes) ?? []);
  const lines = tableRows(values.get(TAB_NAMES.lines) ?? []);
  const ownCompanies = companyIdentitiesFromRows(companyRows);
  const isBuyerCompany = (name: string, taxId = "") =>
    ownCompanies.length > 0 && matchesCompany(name, taxId, ownCompanies);
  const byName = new Map<string, PoCatalogSupplier>();
  for (const row of suppliers) {
    const name = (row.supplier_name ?? "").trim();
    if (!name || isBuyerCompany(name, row.tax_id ?? "")) continue;
    byName.set(name, {
      id: row.supplier_id ?? "",
      name,
      address: (row.address ?? "").trim(),
      taxId: (row.tax_id ?? "").trim(),
      phone: (row.phone ?? "").trim(),
      email: (row.email ?? "").trim(),
      contact: "",
    });
  }
  for (const row of quotes) {
    const name = (row.supplier_name ?? "").trim();
    if (!name || isBuyerCompany(name, row.seller_tax_id ?? "")) continue;
    const current = byName.get(name) ?? { id: row.supplier_id ?? "", name, address: "", taxId: "", phone: "", email: "", contact: "" };
    byName.set(name, {
      ...current,
      address: current.address || (row.seller_address ?? "").trim(),
      taxId: current.taxId || (row.seller_tax_id ?? "").trim(),
      phone: current.phone || (row.seller_phone ?? "").trim() || (row.seller_mobile ?? "").trim(),
      email: current.email || (row.seller_email ?? "").trim(),
      contact: pickCatalogContact(current.contact, row.salesperson ?? ""),
    });
  }
  for (const row of salesDocs) {
    if ((row.counterparty_role ?? "").trim() !== "vendor") continue;
    const name = (row.counterparty_name ?? "").trim();
    if (!name || isBuyerCompany(name, row.counterparty_tax_id ?? "")) continue;
    const current = byName.get(name) ?? {
      id: row.counterparty_id ?? "",
      name,
      address: "",
      taxId: "",
      phone: "",
      email: "",
      contact: "",
    };
    byName.set(name, {
      ...current,
      address: current.address || (row.counterparty_address ?? "").trim(),
      taxId: current.taxId || (row.counterparty_tax_id ?? "").trim(),
      phone: current.phone || (row.counterparty_phone ?? "").trim(),
      email: current.email || (row.counterparty_email ?? "").trim(),
      contact: pickCatalogContact(current.contact, row.counterparty_contact ?? ""),
    });
  }
  const supplierNameById = new Map<string, string>();
  for (const row of suppliers) {
    const id = (row.supplier_id ?? "").trim();
    const name = (row.supplier_name ?? "").trim();
    if (id && name) supplierNameById.set(id, name);
  }
  for (const row of quotes) {
    const id = (row.supplier_id ?? "").trim();
    const name = (row.supplier_name ?? "").trim();
    if (id && name && !supplierNameById.has(id)) supplierNameById.set(id, name);
  }
  const docSupplier = new Map<string, { id: string; name: string }>();
  for (const row of quotes) {
    const docId = (row.doc_id ?? "").trim();
    if (!docId) continue;
    docSupplier.set(docId, { id: (row.supplier_id ?? "").trim(), name: (row.supplier_name ?? "").trim() });
  }
  const byCustomer = new Map<string, PoCatalogCustomer>();
  for (const row of customerRows) {
    const name = (row.customer_name ?? "").trim();
    if (!name) continue;
    byCustomer.set(name, {
      id: (row.customer_id ?? "").trim() || name,
      name,
      address: (row.address ?? "").trim(),
      taxId: (row.tax_id ?? "").trim(),
      phone: (row.phone ?? "").trim(),
      email: (row.email ?? "").trim(),
      contact: "",
    });
  }
  for (const row of salesDocs) {
    if ((row.counterparty_role ?? "").trim() !== "customer") continue;
    const name = (row.counterparty_name ?? "").trim();
    if (!name) continue;
    const current = byCustomer.get(name) ?? {
      id: row.counterparty_id ?? "",
      name,
      address: "",
      taxId: "",
      phone: "",
      email: "",
      contact: "",
    };
    byCustomer.set(name, {
      ...current,
      address: current.address || (row.counterparty_address ?? "").trim(),
      taxId: current.taxId || (row.counterparty_tax_id ?? "").trim(),
      phone: current.phone || (row.counterparty_phone ?? "").trim(),
      email: current.email || (row.counterparty_email ?? "").trim(),
      contact: pickCatalogContact(current.contact, row.counterparty_contact ?? ""),
    });
  }
  for (const row of companyRows) {
    const name = (row.company_name ?? "").trim();
    if (!name) continue;
    byCustomer.set(name, {
      id: (row.company_id ?? "").trim() || name,
      name,
      address: (row.address ?? "").trim(),
      taxId: (row.tax_id ?? "").trim(),
      phone: (row.phone ?? "").trim(),
      email: (row.email ?? "").trim(),
      contact: "",
    });
  }
  for (const row of quotes) {
    const name = (row.customer_name ?? "").trim();
    if (!name) continue;
    const current = byCustomer.get(name) ?? { id: name, name, address: "", taxId: "", phone: "", email: "", contact: "" };
    byCustomer.set(name, {
      ...current,
      address: current.address || (row.customer_address ?? "").trim(),
      taxId: current.taxId || (row.customer_tax_id ?? "").trim(),
      phone: current.phone || (row.customer_phone ?? "").trim(),
      email: current.email || (row.customer_email ?? "").trim(),
      contact: pickCatalogContact(current.contact, row.salesperson ?? ""),
    });
  }

  const items = new Map<string, PoCatalogItem>();
  for (const row of lines) {
    const name = (row.item_name ?? "").trim();
    if (!name) continue;
    const fromDoc = docSupplier.get((row.doc_id ?? "").trim());
    const supplierId = (row.supplier_id ?? "").trim() || fromDoc?.id || "";
    const supplierName = supplierNameById.get(supplierId) || fromDoc?.name || "";
    const key = `${supplierId}\n${name}`;
    const prev = items.get(key);
    items.set(key, {
      name,
      supplierId,
      supplierName,
      unit: (row.standard_unit ?? "").trim() || (row.original_unit ?? "").trim() || prev?.unit || "",
      unitPrice: (row.printed_unit_price ?? "").trim() || (row.effective_unit_price ?? "").trim() || prev?.unitPrice || "",
      sku: (row.sku ?? "").trim() || prev?.sku || "",
      spec: (row.spec ?? "").trim() || prev?.spec || "",
    });
  }
  return {
    suppliers: filterOwnCompaniesFromVendors([...byName.values()], ownCompanies).sort((a, b) =>
      a.name.localeCompare(b.name, "th"),
    ),
    items: [...items.values()].sort((a, b) => a.name.localeCompare(b.name, "th")),
    customers: [...byCustomer.values()].sort((a, b) => a.name.localeCompare(b.name, "th")),
  };
}

export type PurchasePoRow = {
  purchaseId: string;
  poNumber: string;
  folderUrl: string;
  supplierName: string;
  purchasedAt: string;
  createdAt: string;
};

/** สั่งซื้อจากใบเสนอราคา — มีเลข PO + โฟลเดอร์ Drive แต่ยังไม่มีแถว issued */
export async function readPurchasePoRows(token: string, spreadsheetId: string): Promise<PurchasePoRow[]> {
  const rows = await readTable(token, spreadsheetId, TAB_NAMES.purchases);
  return rows
    .map((row) => ({
      purchaseId: (row.purchase_id ?? "").trim(),
      poNumber: (row.po_number ?? "").trim(),
      folderUrl: (row.folder_url ?? "").trim(),
      supplierName: (row.supplier_name ?? "").trim(),
      purchasedAt: (row.purchased_at ?? "").trim(),
      createdAt: (row.created_at ?? "").trim(),
    }))
    .filter((row) => row.poNumber && row.folderUrl);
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

