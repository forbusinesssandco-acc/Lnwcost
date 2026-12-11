import { headerRowsForSchema, sheetDataRowOffset, thaiLabelsForHeaders } from "@/lib/sheets/sheet-header-rows";
import { isProjectCostTab } from "@/constants/projects";
import { requiredTabsInDisplayOrder } from "@/constants/sheet-labels";
import {
  ISSUED_DOC_KINDS,
  REQUIRED_TABS,
  SALES_DOC_HEADERS,
  SALES_DOC_LINE_HEADERS,
  TAB_NAMES,
} from "@/constants/sheets";
import { alignBlankDocGridToSchema } from "@/lib/sheets/blank-doc-schema";
import {
  RETIRED_ISSUED_ENGLISH_DOC_TAB,
  RETIRED_ISSUED_ENGLISH_LINE_TAB,
  RETIRED_THAI_ISSUED_DOC_TAB,
  RETIRED_THAI_ISSUED_LINE_TAB,
  allIssuedDocumentTabTitles,
  allIssuedLineTabTitles,
  allIssuedSyncTabTitles,
  allRetiredBlankDocTabTitles,
  issuedDocLineTabTitle,
  issuedDocTabTitle,
} from "@/lib/sheets/issued-doc-tabs";
import { contactPersonOnly } from "@/lib/parties/seller-from-draft";
import { uniqueSheetTitle } from "@/lib/sheet-title";
import { conflictSheetTitles, gridsMatchAppSchema, planSheetHeal, workbookCellsAreEmpty } from "@/lib/sheets/heal";
import { gridNeedsForWrites, gridResizeRequests } from "@/lib/sheets/sheet-grid-fit";
import {
  applyCompanies,
  repairAllGrids,
  applyDocument,
  applyIssuedSalesDoc,
  applySupplierRecords,
  cloneGrids,
  removeIssuedSalesDoc,
  planOwnedRemoval,
  snapshotRowsForDeletion,
  type SheetDeleteSnapshot,
  planTabFlush,
  sameRows,
  type TabGrid,
} from "@/lib/sheets/mutate";
import {
  applyPurchase,
  revertPurchase,
  revertPurchasesByPoNumber,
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
  driveFileIdFromUrl,
  driveFolderIdFromUrl,
  trashDriveFile,
  trashDriveFolder,
  untrashDriveFile,
  untrashDriveFolder,
} from "@/lib/drive/files";
import { holdQuota, paceSheetsCall, retryDelayMs, tokenKey } from "@/lib/sheets/quota";
import type { IssuedSalesDocRecords } from "@/lib/sheets/build-issued-doc";
import { chooseIssuedKindSpreadsheetId } from "@/lib/sheets/issued-kind-spreadsheet";
import type { SyncRecords } from "@/lib/sheets/rows";
import {
  issuedKindFromFolderWorkbookTitle,
  issuedKindSpreadsheetTitle,
  issuedKindWorkbookTitleCandidates,
} from "@/lib/po/issued-doc-labels";

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const DRIVE = "https://www.googleapis.com/drive/v3/files";
const SHEET_MIME = "application/vnd.google-apps.spreadsheet";
const KIND_SHEET_MARK = "lnwcostSheetKind";

export class SheetsError extends Error {
  constructor(readonly status: number) {
    super("sheets_failed");
  }
}

interface SheetProps {
  title: string;
  sheetId: number;
  columnCount?: number;
  rowCount?: number;
}

const RETRYABLE = new Set([429, 500, 503]);
const READ_CACHE_MS = 20_000;
const readCache = new Map<string, { at: number; text: string }>();
const readInflight = new Map<string, Promise<unknown>>();
const readEpoch = new Map<string, number>();

type HistoryScope = "full" | "ids";

interface HistoryTables {
  title: string;
  ownerEmail: string;
  quotes: Record<string, string>[];
  suppliers: Record<string, string>[];
}

const HISTORY_CACHE_MS = 15_000;
const historyCache = new Map<string, { at: number; value: HistoryTables }>();
const historyInflight = new Map<string, Promise<HistoryTables>>();
const historyEpoch = new Map<string, number>();
const catalogEpoch = new Map<string, number>();

function spreadsheetIdFromUrl(url: string): string | null {
  return url.match(/spreadsheets\/([a-zA-Z0-9-_]+)/)?.[1] ?? null;
}

function dropCachedReads(token: string, spreadsheetId: string | null): void {
  if (!spreadsheetId) return;
  const prefix = `${tokenKey(token)}:${spreadsheetId}:`;
  readEpoch.set(prefix, (readEpoch.get(prefix) ?? 0) + 1);
  for (const cacheKey of readCache.keys()) {
    if (cacheKey.startsWith(prefix)) readCache.delete(cacheKey);
  }
  for (const cacheKey of historyCache.keys()) {
    if (cacheKey.startsWith(prefix)) historyCache.delete(cacheKey);
  }
  for (const scope of ["full", "ids"] as const) {
    const key = `${prefix}${scope}`;
    historyEpoch.set(key, (historyEpoch.get(key) ?? 0) + 1);
  }
  catalogEpoch.set(`${prefix}catalog`, (catalogEpoch.get(`${prefix}catalog`) ?? 0) + 1);
}

async function googleFetch<T>(token: string, url: string, init?: RequestInit): Promise<T> {
  const key = tokenKey(token);
  const method = (init?.method ?? "GET").toUpperCase();
  const spreadsheetId = spreadsheetIdFromUrl(url);
  const cacheKey = spreadsheetId ? `${key}:${spreadsheetId}:${url}` : "";
  const epochPrefix = spreadsheetId ? `${key}:${spreadsheetId}:` : "";
  if (method === "GET" && cacheKey) {
    const hit = readCache.get(cacheKey);
    if (hit && Date.now() - hit.at < READ_CACHE_MS) {
      if (!hit.text) return {} as T;
      return JSON.parse(hit.text) as T;
    }
    const pending = readInflight.get(`${cacheKey}#${readEpoch.get(epochPrefix) ?? 0}`);
    if (pending) return pending as Promise<T>;
  } else {
    dropCachedReads(token, spreadsheetId);
  }
  const epoch = epochPrefix ? (readEpoch.get(epochPrefix) ?? 0) : 0;
  const run = (async (): Promise<T> => {
  let lastStatus = 502;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await paceSheetsCall(key);
    const response = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
    const text = await response.text();
    if (response.ok) {
      if (method === "GET" && cacheKey && (readEpoch.get(epochPrefix) ?? 0) === epoch) {
        readCache.set(cacheKey, { at: Date.now(), text });
      }
      if (!text) return {} as T;
      try {
        return JSON.parse(text) as T;
      } catch {
        throw new SheetsError(502);
      }
    }
    lastStatus = response.status;
    if (!RETRYABLE.has(response.status) || attempt === 3) {
      console.error(JSON.stringify({ sheets: response.status, detail: text.slice(0, 200) }));
      throw new SheetsError(response.status);
    }
    const retryAfter = response.headers.get("Retry-After");
    const wait = Math.max(retryDelayMs(attempt, retryAfter), response.status === 429 && !retryAfter ? 8_000 : 0);
    if (response.status === 429) holdQuota(key, wait);
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
  throw new SheetsError(lastStatus);
  })();
  if (method === "GET" && cacheKey) {
    const inflightKey = `${cacheKey}#${epoch}`;
    readInflight.set(inflightKey, run);
    void run.finally(() => {
      if (readInflight.get(inflightKey) === run) readInflight.delete(inflightKey);
    });
  }
  return run;
}

/** A1 notation quotes any sheet title, including spaces and apostrophes. */
export function quotedSheet(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

export function columnLetter(index: number): string {
  let current = index + 1;
  let letters = "";
  while (current > 0) {
    const remainder = (current - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    current = Math.floor((current - 1) / 26);
  }
  return letters;
}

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
  const params = new URLSearchParams();
  for (const tab of REQUIRED_TABS) params.append("ranges", `${quotedSheet(tab.title)}!1:1`);
  params.set("majorDimension", "ROWS");
  const data = await googleFetch<{ valueRanges?: { values?: unknown[][] }[] }>(
    token,
    `${SHEETS}/${spreadsheetId}/values:batchGet?${params}`,
  );
  const tabs = REQUIRED_TABS.map((tab, index) => ({
    title: tab.title,
    headers: gridCells(data.valueRanges?.[index]?.values)[0] ?? [],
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
  const params = new URLSearchParams();
  for (const title of titles) params.append("ranges", `${quotedSheet(title)}!1:1`);
  params.set("majorDimension", "ROWS");
  const data = await googleFetch<{ valueRanges?: { values?: unknown[][] }[] }>(
    token,
    `${SHEETS}/${spreadsheetId}/values:batchGet?${params}`,
  );
  return {
    title: meta.title,
    tabs: titles.map((title, index) => ({
      title,
      headers: gridCells(data.valueRanges?.[index]?.values)[0] ?? [],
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
  const params = new URLSearchParams();
  for (const index of columnIndexes) {
    const letter = columnLetter(index);
    params.append("ranges", `${quotedSheet(tab)}!${letter}${startRow}:${letter}${endRow}`);
  }
  params.set("majorDimension", "ROWS");
  const data = await googleFetch<{ valueRanges?: { values?: unknown[][] }[] }>(
    token,
    `${SHEETS}/${spreadsheetId}/values:batchGet?${params}`,
  );
  const columns = columnIndexes.map((_, index) => gridCells(data.valueRanges?.[index]?.values).map((row) => row[0] ?? ""));
  const height = Math.max(0, ...columns.map((column) => column.length), endRow - startRow + 1);
  const rows: string[][] = [];
  for (let row = 0; row < height; row += 1) {
    const cells = columns.map((column) => column[row] ?? "");
    if (cells.every((cell) => !cell.trim())) continue;
    rows.push(cells);
  }
  return rows;
}

async function spreadsheetMeta(token: string, spreadsheetId: string): Promise<{ title: string; sheets: SheetProps[] }> {
  const data = await googleFetch<{
    properties?: { title?: string };
    sheets?: {
      properties?: {
        title?: string;
        sheetId?: number;
        gridProperties?: { columnCount?: number; rowCount?: number };
      };
    }[];
  }>(
    token,
    `${SHEETS}/${spreadsheetId}?fields=properties.title,sheets.properties(sheetId,title,gridProperties(columnCount,rowCount))`,
  );
  return {
    title: data.properties?.title ?? "",
    sheets: (data.sheets ?? []).map((sheet) => ({
      title: sheet.properties?.title ?? "",
      sheetId: sheet.properties?.sheetId ?? 0,
      columnCount: sheet.properties?.gridProperties?.columnCount,
      rowCount: sheet.properties?.gridProperties?.rowCount,
    })),
  };
}

function gridCells(values: unknown[] | undefined): string[][] {
  if (!Array.isArray(values)) return [];
  return values.map((row) => (Array.isArray(row) ? row : []).map((cell) => String(cell ?? "")));
}

const QUOTE_DOC_ID = "doc_id";

/** Home presence only needs document ids. Column A stays doc_id because heals append headers. */
async function readQuoteDocIdColumn(token: string, spreadsheetId: string): Promise<string[][] | null> {
  const params = new URLSearchParams();
  params.append("ranges", `${quotedSheet(TAB_NAMES.quotes)}!A:A`);
  params.set("majorDimension", "ROWS");
  try {
    const data = await googleFetch<{ valueRanges?: { values?: unknown[][] }[] }>(
      token,
      `${SHEETS}/${spreadsheetId}/values:batchGet?${params}`,
    );
    return gridCells(data.valueRanges?.[0]?.values);
  } catch (error) {
    if (error instanceof SheetsError && (error.status === 400 || error.status === 404)) return null;
    throw error;
  }
}

async function batchRead(token: string, spreadsheetId: string, titles: string[]): Promise<Map<string, string[][]>> {
  const found = new Map<string, string[][]>();
  if (titles.length === 0) return found;
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const existing = new Set(meta.sheets.map((sheet) => sheet.title));
  const wanted = titles.filter((title) => existing.has(title));
  for (const title of titles) {
    if (!existing.has(title)) found.set(title, []);
  }
  if (wanted.length === 0) return found;
  const params = new URLSearchParams();
  for (const title of wanted) params.append("ranges", `${quotedSheet(title)}!A:ZZ`);
  params.set("majorDimension", "ROWS");
  try {
    const data = await googleFetch<{ valueRanges?: { values?: unknown[][] }[] }>(
      token,
      `${SHEETS}/${spreadsheetId}/values:batchGet?${params}`,
    );
    wanted.forEach((title, index) => {
      found.set(title, gridCells(data.valueRanges?.[index]?.values));
    });
    return found;
  } catch (error) {
    if (!(error instanceof SheetsError) || (error.status !== 400 && error.status !== 413)) throw error;
    for (const title of wanted) found.set(title, await readValues(token, spreadsheetId, title));
    return found;
  }
}

function toGrid(values: string[][], fallback: readonly string[]): TabGrid {
  const header = values[0];
  const headers = header && header.length > 0 ? header : [...fallback];
  const offset = values.length > 0 ? sheetDataRowOffset(values) : 1;
  const rows = values.length > offset ? values.slice(offset) : [];
  return { headers: [...headers], rows: rows.map((row) => [...row]) };
}

interface PreparedWorkbook {
  title: string;
  createdTabs: string[];
  addedHeaders: number;
  sheetIds: Map<string, number>;
  grids: Record<string, TabGrid>;
}

const prepareLocks = new Map<string, Promise<unknown>>();

function withPrepareLock<T>(spreadsheetId: string, work: () => Promise<T>): Promise<T> {
  const previous = prepareLocks.get(spreadsheetId) ?? Promise.resolve();
  const run = previous.catch(() => undefined).then(work);
  const tracked = run.finally(() => {
    if (prepareLocks.get(spreadsheetId) === tracked) prepareLocks.delete(spreadsheetId);
  });
  prepareLocks.set(spreadsheetId, tracked);
  return run;
}

async function prepareWorkbook(
  token: string,
  spreadsheetId: string,
  adoptBlank = false,
): Promise<PreparedWorkbook> {
  return withPrepareLock(spreadsheetId, () => prepareWorkbookUnlocked(token, spreadsheetId, adoptBlank));
}

async function adoptBlankWorkbook(
  token: string,
  spreadsheetId: string,
  title: string,
  oldSheetIds: number[],
): Promise<PreparedWorkbook> {
  const tabs = requiredTabsInDisplayOrder();
  const created = await googleFetch<{
    replies?: { addSheet?: { properties?: { sheetId?: number; title?: string } } }[];
  }>(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: tabs.map((tab) => ({ addSheet: { properties: { title: tab.title } } })),
    }),
  });
  const sheetIds = new Map<string, number>();
  for (const reply of created.replies ?? []) {
    const props = reply.addSheet?.properties;
    if (props?.title && props.sheetId != null) sheetIds.set(props.title, props.sheetId);
  }
  if (oldSheetIds.length > 0) {
    await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({
        requests: oldSheetIds.map((sheetId) => ({ deleteSheet: { sheetId } })),
      }),
    });
  }
  const writes = tabs.map((tab) => ({
    range: `${quotedSheet(tab.title)}!A1`,
    values: headerRowsForSchema(tab.headers),
  }));
  await writeRanges(token, spreadsheetId, writes);
  const grids: Record<string, TabGrid> = {};
  for (const tab of REQUIRED_TABS) {
    grids[tab.title] = toGrid(headerRowsForSchema(tab.headers), tab.headers);
  }
  return { title, createdTabs: tabs.map((tab) => tab.title), addedHeaders: 0, sheetIds, grids };
}

async function prepareWorkbookUnlocked(
  token: string,
  spreadsheetId: string,
  adoptBlank = false,
): Promise<PreparedWorkbook> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  let kindMark = await spreadsheetKindMark(token, spreadsheetId);
  if (!kindMark) {
    const fromTitle = issuedKindFromFolderWorkbookTitle(meta.title);
    if (fromTitle) {
      kindMark = fromTitle;
      await stampKindSpreadsheet(token, spreadsheetId, fromTitle);
    }
  }
  if (kindMark) {
    return prepareKindWorkbookUnlocked(token, spreadsheetId, kindMark);
  }
  const conflictIds = meta.sheets
    .filter((sheet) => conflictSheetTitles([sheet.title]).length > 0)
    .map((sheet) => sheet.sheetId);
  if (conflictIds.length > 0) {
    await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({
        requests: conflictIds.map((sheetId) => ({ deleteSheet: { sheetId } })),
      }),
    });
    meta.sheets = meta.sheets.filter((sheet) => !conflictIds.includes(sheet.sheetId));
  }
  const titles = meta.sheets.map((sheet) => sheet.title).filter(Boolean);
  const values = await batchRead(token, spreadsheetId, titles);
  const snapshots = titles.map((title) => ({ title, headers: values.get(title)?.[0] ?? [] }));
  if (adoptBlank && workbookCellsAreEmpty([...values.values()]) && !gridsMatchAppSchema(snapshots)) {
    return adoptBlankWorkbook(
      token,
      spreadsheetId,
      meta.title,
      meta.sheets.map((sheet) => sheet.sheetId),
    );
  }
  const plan = planSheetHeal(snapshots);
  if (plan.createTabs.length > 0) {
    const created = await googleFetch<{
      replies?: { addSheet?: { properties?: { sheetId?: number; title?: string } } }[];
    }>(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({
        requests: plan.createTabs.map((title) => ({ addSheet: { properties: { title } } })),
      }),
    });
    const raced: number[] = [];
    for (const reply of created.replies ?? []) {
      const props = reply.addSheet?.properties;
      if (!props?.title || props.sheetId == null) continue;
      if (conflictSheetTitles([props.title]).length > 0) {
        raced.push(props.sheetId);
        continue;
      }
      meta.sheets.push({ title: props.title, sheetId: props.sheetId });
    }
    if (raced.length > 0) {
      await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
        method: "POST",
        body: JSON.stringify({ requests: raced.map((sheetId) => ({ deleteSheet: { sheetId } })) }),
      });
      plan.createTabs = plan.createTabs.filter((title) => meta.sheets.some((sheet) => sheet.title === title));
    }
  }
  const writes: { range: string; values: string[][] }[] = [];
  for (const title of plan.createTabs) {
    const headers = REQUIRED_TABS.find((tab) => tab.title === title)?.headers ?? [];
    const headerBlock = headerRowsForSchema(headers);
    writes.push({ range: `${quotedSheet(title)}!A1`, values: headerBlock });
    values.set(title, headerBlock);
  }
  for (const append of plan.appendHeaders) {
    const existing = snapshots.find((sheet) => sheet.title === append.tab)?.headers.length ?? 0;
    writes.push({ range: `${quotedSheet(append.tab)}!${columnLetter(existing)}1`, values: [append.headers] });
    const rows = values.get(append.tab) ?? [];
    const header = [...(rows[0] ?? []), ...append.headers];
    if (rows.length === 0) {
      values.set(append.tab, [header]);
    } else {
      rows[0] = header;
      const offset = sheetDataRowOffset(rows);
      if (offset === 2 && rows[1]) {
        rows[1] = [...rows[1], ...thaiLabelsForHeaders(append.headers)];
        writes.push({
          range: `${quotedSheet(append.tab)}!${columnLetter(rows[1].length - append.headers.length)}2`,
          values: [thaiLabelsForHeaders(append.headers)],
        });
      }
      values.set(append.tab, rows);
    }
  }
  await writeRanges(token, spreadsheetId, writes);
  const grids: Record<string, TabGrid> = {};
  for (const tab of REQUIRED_TABS) {
    grids[tab.title] = toGrid(values.get(tab.title) ?? [], tab.headers);
  }
  for (const legacy of [
    { title: TAB_NAMES.salesDocs, headers: SALES_DOC_HEADERS },
    { title: TAB_NAMES.salesDocLines, headers: SALES_DOC_LINE_HEADERS },
    ...Object.values(RETIRED_THAI_ISSUED_DOC_TAB).map((title) => ({
      title,
      headers: SALES_DOC_HEADERS,
    })),
    ...Object.values(RETIRED_THAI_ISSUED_LINE_TAB).map((title) => ({
      title,
      headers: SALES_DOC_LINE_HEADERS,
    })),
    ...Object.values(RETIRED_ISSUED_ENGLISH_DOC_TAB).map((title) => ({
      title,
      headers: SALES_DOC_HEADERS,
    })),
    ...Object.values(RETIRED_ISSUED_ENGLISH_LINE_TAB).map((title) => ({
      title,
      headers: SALES_DOC_LINE_HEADERS,
    })),
  ] as const) {
    if (!titles.includes(legacy.title)) continue;
    grids[legacy.title] = toGrid(values.get(legacy.title) ?? [], [...legacy.headers]);
  }
  for (const title of allIssuedSyncTabTitles()) {
    const grid = grids[title];
    if (!grid) continue;
    grids[title] = alignBlankDocGridToSchema(grid, title.endsWith("_document_lines"));
  }
  return {
    title: meta.title,
    createdTabs: plan.createTabs,
    addedHeaders: plan.appendHeaders.reduce((sum, item) => sum + item.headers.length, 0),
    sheetIds: new Map(meta.sheets.map((sheet) => [sheet.title, sheet.sheetId])),
    grids,
  };
}

function issuedSalesDocTableRows(values: Map<string, string[][]>): Record<string, string>[] {
  const rows: Record<string, string>[] = [];
  for (const title of [
    ...allIssuedDocumentTabTitles(),
    ...Object.values(RETIRED_THAI_ISSUED_DOC_TAB),
    ...Object.values(RETIRED_ISSUED_ENGLISH_DOC_TAB),
    TAB_NAMES.salesDocs,
  ]) {
    rows.push(...tableRows(values.get(title) ?? []));
  }
  return rows;
}

async function readValues(token: string, spreadsheetId: string, tab: string): Promise<string[][]> {
  const range = encodeURIComponent(`${quotedSheet(tab)}!A:ZZ`);
  const data = await googleFetch<{ values?: unknown[][] }>(
    token,
    `${SHEETS}/${spreadsheetId}/values/${range}`,
  );
  return gridCells(data.values);
}

function rowObject(headers: string[], row: string[]): Record<string, string> {
  return Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""]));
}

function tableRows(values: string[][]): Record<string, string>[] {
  if (values.length === 0) return [];
  const headers = values[0] ?? [];
  const offset = sheetDataRowOffset(values);
  return values
    .slice(offset)
    .filter((row) => row.some((cell) => cell.trim() !== ""))
    .map((row) => rowObject(headers, row));
}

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

type SheetsValueInputOption = "RAW" | "USER_ENTERED";

async function ensureGridFitsWrites(
  token: string,
  spreadsheetId: string,
  data: { range: string; values: string[][] }[],
): Promise<void> {
  const needs = gridNeedsForWrites(data);
  if (needs.size === 0) return;
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const requests = gridResizeRequests(meta.sheets, needs);
  if (requests.length === 0) return;
  await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ requests }),
  });
}

async function writeRanges(
  token: string,
  spreadsheetId: string,
  data: { range: string; values: string[][] }[],
  valueInputOption: SheetsValueInputOption = "RAW",
): Promise<void> {
  if (data.length === 0) return;
  await ensureGridFitsWrites(token, spreadsheetId, data);
  await googleFetch(token, `${SHEETS}/${spreadsheetId}/values:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ valueInputOption, data }),
  });
}

/** คอลัมน์ตัวเลขบนชีต — แสดงคั่นหลัก , ในหน้า Google Sheets */
export async function applyTabColumnNumberFormat(
  token: string,
  spreadsheetId: string,
  tab: string,
  startColumnIndex: number,
  endColumnIndex: number,
  pattern = "#,##0.00",
): Promise<void> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const sheet = meta.sheets.find((entry) => entry.title === tab);
  if (!sheet?.sheetId) return;
  await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: [
        {
          repeatCell: {
            range: {
              sheetId: sheet.sheetId,
              startRowIndex: 1,
              endRowIndex: 5000,
              startColumnIndex,
              endColumnIndex,
            },
            cell: {
              userEnteredFormat: {
                numberFormat: { type: "NUMBER", pattern },
              },
            },
            fields: "userEnteredFormat.numberFormat",
          },
        },
      ],
    }),
  });
}

export { uniqueSheetTitle };

export async function listAppSpreadsheets(
  token: string,
  trashed = false,
): Promise<{ id: string; title: string }[]> {
  const params = new URLSearchParams({
    q: `mimeType='application/vnd.google-apps.spreadsheet' and trashed=${trashed ? "true" : "false"}`,
    fields: "files(id,name)",
    pageSize: "50",
    spaces: "drive",
  });
  const data = await googleFetch<{ files?: { id?: string; name?: string }[] }>(token, `${DRIVE}?${params.toString()}`);
  return (data.files ?? [])
    .filter((file): file is { id: string; name?: string } => Boolean(file.id))
    .map((file) => ({ id: file.id, title: file.name?.trim() || "ชีต" }));
}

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

export async function trashSpreadsheet(token: string, spreadsheetId: string): Promise<void> {
  await googleFetch(token, `${DRIVE}/${encodeURIComponent(spreadsheetId)}`, {
    method: "PATCH",
    body: JSON.stringify({ trashed: true }),
  });
}

export async function renameSpreadsheet(token: string, spreadsheetId: string, title: string): Promise<void> {
  await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: [{ updateSpreadsheetProperties: { properties: { title }, fields: "title" } }],
    }),
  });
}

export async function readSpreadsheetTitle(token: string, spreadsheetId: string): Promise<string> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  return meta.title;
}

export async function readOwner(token: string, spreadsheetId: string): Promise<string> {
  try {
    const data = await googleFetch<{ owners?: { emailAddress?: string }[] }>(
      token,
      `${DRIVE}/${spreadsheetId}?fields=owners(emailAddress)`,
    );
    return data.owners?.[0]?.emailAddress ?? "";
  } catch {
    return "";
  }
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

const SYNC_TABS = [
  TAB_NAMES.quotes,
  TAB_NAMES.suppliers,
  TAB_NAMES.companies,
  TAB_NAMES.lines,
  TAB_NAMES.history,
  TAB_NAMES.banks,
] as const;

const COMPANY_SYNC_TABS = [TAB_NAMES.companies] as const;
const SUPPLIER_SYNC_TABS = [TAB_NAMES.suppliers] as const;

const ISSUED_SALES_SYNC_TABS = [
  ...allIssuedSyncTabTitles(),
  ...allRetiredBlankDocTabTitles(),
  TAB_NAMES.suppliers,
  TAB_NAMES.customers,
  TAB_NAMES.salesDocs,
  TAB_NAMES.salesDocLines,
] as const;

const PURCHASE_TABS = [TAB_NAMES.purchases, TAB_NAMES.purchaseLines] as const;

async function flushGrids(
  token: string,
  spreadsheetId: string,
  sheetIds: Map<string, number>,
  before: Record<string, TabGrid>,
  after: Record<string, TabGrid>,
  tabs: readonly string[] = SYNC_TABS,
): Promise<void> {
  const data: { range: string; values: string[][] }[] = [];
  const deletes: { deleteDimension: { range: { sheetId: number; dimension: "ROWS"; startIndex: number; endIndex: number } } }[] = [];
  for (const tab of tabs) {
    const plan = planTabFlush(tab, before[tab]?.rows ?? [], after[tab]?.rows ?? []);
    if (!plan) continue;
    if (plan.values) data.push({ range: `${quotedSheet(tab)}!A2`, values: plan.values });
    if (plan.deleteStart == null || plan.deleteEnd == null) continue;
    const sheetId = sheetIds.get(tab);
    if (sheetId == null) continue;
    deletes.push({
      deleteDimension: {
        range: { sheetId, dimension: "ROWS", startIndex: plan.deleteStart, endIndex: plan.deleteEnd },
      },
    });
  }
  await writeRanges(token, spreadsheetId, data);
  if (deletes.length === 0) return;
  await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ requests: deletes }),
  });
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

async function spreadsheetFileLive(token: string, fileId: string): Promise<boolean> {
  try {
    const file = await googleFetch<{ mimeType?: string; trashed?: boolean }>(
      token,
      `${DRIVE}/${encodeURIComponent(fileId)}?fields=mimeType,trashed`,
    );
    return file.mimeType === SHEET_MIME && !file.trashed;
  } catch (error) {
    if (error instanceof SheetsError && (error.status === 404 || error.status === 400)) return false;
    throw error;
  }
}

async function findMarkedKindSpreadsheet(token: string, kind: string): Promise<string | null> {
  const params = new URLSearchParams({
    q: `appProperties has { key='${KIND_SHEET_MARK}' and value='${kind}' } and mimeType='${SHEET_MIME}' and trashed=false`,
    fields: "files(id)",
    pageSize: "1",
    spaces: "drive",
  });
  const found = await googleFetch<{ files?: { id?: string }[] }>(token, `${DRIVE}?${params.toString()}`);
  return found.files?.[0]?.id ?? null;
}

async function findKindSpreadsheet(token: string, kind: string): Promise<string | null> {
  const marked = await findMarkedKindSpreadsheet(token, kind);
  if (marked) return marked;
  for (const rawTitle of issuedKindWorkbookTitleCandidates(kind)) {
    const title = rawTitle.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    const params = new URLSearchParams({
      q: `mimeType='${SHEET_MIME}' and name='${title}' and trashed=false`,
      fields: "files(id)",
      pageSize: "2",
      spaces: "drive",
    });
    const found = await googleFetch<{ files?: { id?: string }[] }>(token, `${DRIVE}?${params.toString()}`);
    const files = (found.files ?? []).filter((file) => file.id);
    if (files.length !== 1 || !files[0]?.id) continue;
    await stampKindSpreadsheet(token, files[0].id, kind);
    return files[0].id;
  }
  return null;
}

export async function stampKindSpreadsheet(token: string, spreadsheetId: string, kind: string): Promise<void> {
  await googleFetch(token, `${DRIVE}/${encodeURIComponent(spreadsheetId)}`, {
    method: "PATCH",
    body: JSON.stringify({ appProperties: { [KIND_SHEET_MARK]: kind } }),
  });
}

/** ติด lnwcostSheetKind บนชีตชนิดที่ค้นเจอจากชื่อ; คืนรายการที่ stamp หรือมีเครื่องหมายอยู่แล้ว */
export async function healKindSpreadsheetMarks(
  token: string,
): Promise<Array<{ kind: string; spreadsheetId: string; status: "stamped" | "already_marked" }>> {
  const out: Array<{ kind: string; spreadsheetId: string; status: "stamped" | "already_marked" }> = [];
  for (const kind of ISSUED_DOC_KINDS) {
    const marked = await findMarkedKindSpreadsheet(token, kind);
    if (marked) {
      out.push({ kind, spreadsheetId: marked, status: "already_marked" });
      continue;
    }
    const found = await findKindSpreadsheet(token, kind);
    if (found) out.push({ kind, spreadsheetId: found, status: "stamped" });
  }
  return out;
}

async function spreadsheetKindMark(token: string, spreadsheetId: string): Promise<string | null> {
  const meta = await googleFetch<{ appProperties?: Record<string, string> }>(
    token,
    `${DRIVE}/${encodeURIComponent(spreadsheetId)}?fields=appProperties`,
  ).catch(() => null);
  return meta?.appProperties?.[KIND_SHEET_MARK]?.trim() || null;
}

async function pruneKindSpreadsheetTabs(
  token: string,
  spreadsheetId: string,
  docTitle: string,
  lineTitle: string,
): Promise<void> {
  const keep = new Set([docTitle, lineTitle]);
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const extras = meta.sheets.filter((sheet) => !keep.has(sheet.title)).map((sheet) => sheet.sheetId);
  if (extras.length === 0) return;
  await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ requests: extras.map((sheetId) => ({ deleteSheet: { sheetId } })) }),
  });
}

async function prepareKindWorkbookUnlocked(
  token: string,
  spreadsheetId: string,
  kind: string,
): Promise<PreparedWorkbook> {
  const docTitle = issuedDocTabTitle(kind);
  const lineTitle = issuedDocLineTabTitle(kind);
  if (!docTitle || !lineTitle) throw new SheetsError(400);
  const sheetIds = await ensureKindTabs(token, spreadsheetId, docTitle, lineTitle);
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const values = await batchRead(token, spreadsheetId, [docTitle, lineTitle]);
  const grids: Record<string, TabGrid> = {
    [docTitle]: toGrid(values.get(docTitle) ?? [], SALES_DOC_HEADERS),
    [lineTitle]: toGrid(values.get(lineTitle) ?? [], SALES_DOC_LINE_HEADERS),
  };
  return {
    title: meta.title,
    createdTabs: [],
    addedHeaders: 0,
    sheetIds,
    grids,
  };
}

async function createIssuedKindSpreadsheet(token: string, kind: string): Promise<string> {
  const docTitle = issuedDocTabTitle(kind);
  const lineTitle = issuedDocLineTabTitle(kind);
  if (!docTitle || !lineTitle) throw new SheetsError(400);
  const created = await googleFetch<{ spreadsheetId?: string }>(token, SHEETS, {
    method: "POST",
    body: JSON.stringify({
      properties: { title: issuedKindSpreadsheetTitle(kind) },
      sheets: [{ properties: { title: docTitle } }, { properties: { title: lineTitle } }],
    }),
  });
  if (!created.spreadsheetId) throw new SheetsError(502);
  await writeRanges(token, created.spreadsheetId, [
    { range: `${quotedSheet(docTitle)}!A1`, values: [[...SALES_DOC_HEADERS]] },
    { range: `${quotedSheet(lineTitle)}!A1`, values: [[...SALES_DOC_LINE_HEADERS]] },
  ]);
  await stampKindSpreadsheet(token, created.spreadsheetId, kind);
  return created.spreadsheetId;
}

async function ensureKindTabs(
  token: string,
  spreadsheetId: string,
  docTitle: string,
  lineTitle: string,
): Promise<Map<string, number>> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const missing = [docTitle, lineTitle].filter((title) => !meta.sheets.some((sheet) => sheet.title === title));
  if (missing.length > 0) {
    const created = await googleFetch<{
      replies?: { addSheet?: { properties?: { sheetId?: number; title?: string } } }[];
    }>(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({
        requests: missing.map((title) => ({ addSheet: { properties: { title } } })),
      }),
    });
    for (const reply of created.replies ?? []) {
      const props = reply.addSheet?.properties;
      if (props?.title && props.sheetId != null) meta.sheets.push({ title: props.title, sheetId: props.sheetId });
    }
  }
  const values = await batchRead(token, spreadsheetId, [docTitle, lineTitle]);
  const writes: { range: string; values: string[][] }[] = [];
  for (const [title, headers] of [
    [docTitle, SALES_DOC_HEADERS],
    [lineTitle, SALES_DOC_LINE_HEADERS],
  ] as const) {
    const first = values.get(title)?.[0] ?? [];
    if (first.some((cell) => cell.trim())) continue;
    writes.push({ range: `${quotedSheet(title)}!A1`, values: [[...headers]] });
  }
  await writeRanges(token, spreadsheetId, writes);
  await pruneKindSpreadsheetTabs(token, spreadsheetId, docTitle, lineTitle);
  const trimmedMeta = await spreadsheetMeta(token, spreadsheetId);
  return new Map(trimmedMeta.sheets.map((sheet) => [sheet.title, sheet.sheetId]));
}

async function writeIssuedKindRows(
  token: string,
  spreadsheetId: string,
  records: IssuedSalesDocRecords,
  createdBy: string,
): Promise<void> {
  const kind = (records.document.doc_kind ?? "").trim();
  const docTitle = issuedDocTabTitle(kind);
  const lineTitle = issuedDocLineTabTitle(kind);
  if (!docTitle || !lineTitle) throw new SheetsError(400);
  const wantTitle = issuedKindSpreadsheetTitle(kind);
  const workbookTitle = (await spreadsheetMeta(token, spreadsheetId)).title.trim();
  // ย้ายใน Drive ใช้รหัสไฟล์เดิม — เปลี่ยนชื่อได้; แปลงเฉพาะชื่อเก่าที่ตรงรูปแบบระบบ
  if (issuedKindWorkbookTitleCandidates(kind).includes(workbookTitle) && workbookTitle !== wantTitle) {
    await renameSpreadsheet(token, spreadsheetId, wantTitle);
  }
  const sheetIds = await ensureKindTabs(token, spreadsheetId, docTitle, lineTitle);
  const values = await batchRead(token, spreadsheetId, [docTitle, lineTitle]);
  const grids: Record<string, TabGrid> = {
    [docTitle]: toGrid(values.get(docTitle) ?? [], SALES_DOC_HEADERS),
    [lineTitle]: toGrid(values.get(lineTitle) ?? [], SALES_DOC_LINE_HEADERS),
  };
  const before = cloneGrids(grids);
  const applied = applyIssuedSalesDoc(grids, records, createdBy);
  if (!applied.ok) throw new SheetsError(applied.status);
  const tabs = [docTitle, lineTitle];
  if (tabs.every((tab) => sameRows(before[tab]?.rows ?? [], grids[tab]?.rows ?? []))) return;
  await flushGrids(token, spreadsheetId, sheetIds, before, grids, tabs);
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

export async function syncCompanyRecords(
  token: string,
  spreadsheetId: string,
  companyRows: Record<string, string>[],
): Promise<{ ok: boolean; status?: number }> {
  if (companyRows.length === 0) return { ok: true };
  const prepared = await prepareWorkbook(token, spreadsheetId, true);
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

export async function restoreOwnedDocuments(
  token: string,
  spreadsheetId: string,
  snapshot: SheetDeleteSnapshot,
  driveFileIds: string[],
): Promise<void> {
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
    const matrix = records.map((record) => headers.map((header) => record[header] ?? ""));
    await appendTabValues(token, spreadsheetId, tab, matrix);
  }

  for (const fileId of driveFileIds) {
    await untrashDriveFile(token, fileId).catch(() => undefined);
  }
  for (const folderId of snapshot.purchaseFolderIds) {
    await untrashDriveFolder(token, folderId).catch(() => undefined);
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
  const seen = new Set<string>();
  const rows: Record<string, string>[] = [];
  const push = (batch: Record<string, string>[]) => {
    for (const row of batch) {
      const fileId = driveFileIdFromUrl(row.drive_url ?? "");
      const key =
        fileId ??
        `${(row.doc_kind ?? "").trim()}:${(row.doc_number ?? "").trim()}:${(row.doc_id ?? "").trim()}`;
      if (!key.trim() || seen.has(key)) continue;
      seen.add(key);
      rows.push(row);
    }
  };
  push(await readIssuedSalesDocuments(token, mainSpreadsheetId));
  for (const kind of ISSUED_DOC_KINDS) {
    const kindSheetId = await findKindSpreadsheet(token, kind);
    if (!kindSheetId || kindSheetId === mainSpreadsheetId) continue;
    const docTitle = issuedDocTabTitle(kind);
    const lineTitle = issuedDocLineTabTitle(kind);
    if (docTitle && lineTitle) {
      await ensureKindTabs(token, kindSheetId, docTitle, lineTitle);
    }
    push(await readIssuedSalesDocuments(token, kindSheetId));
  }
  return rows;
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
): Promise<void> {
  const existing = await readValues(token, spreadsheetId, tab);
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
  await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: sheetIds.map((sheetId) => ({ deleteSheet: { sheetId } })),
    }),
  });
}
