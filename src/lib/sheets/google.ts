import { REQUIRED_TABS, TAB_NAMES } from "@/constants/sheets";
import { uniqueSheetTitle } from "@/lib/sheet-title";
import { planSheetHeal } from "@/lib/sheets/heal";
import { applyDocument, cloneGrids, planOwnedRemoval, planTabFlush, type TabGrid } from "@/lib/sheets/mutate";
import { quoteBusinessKey } from "@/lib/quote-data-key";
import { holdQuota, paceSheetsCall, retryDelayMs, tokenKey } from "@/lib/sheets/quota";
import type { SyncRecords } from "@/lib/sheets/rows";

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const DRIVE = "https://www.googleapis.com/drive/v3/files";

export class SheetsError extends Error {
  constructor(readonly status: number) {
    super("sheets_failed");
  }
}

interface SheetProps {
  title: string;
  sheetId: number;
}

const RETRYABLE = new Set([429, 500, 503]);
const READ_CACHE_MS = 20_000;
const readCache = new Map<string, { at: number; text: string }>();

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

function spreadsheetIdFromUrl(url: string): string | null {
  return url.match(/spreadsheets\/([a-zA-Z0-9-_]+)/)?.[1] ?? null;
}

function dropCachedReads(token: string, spreadsheetId: string | null): void {
  if (!spreadsheetId) return;
  const prefix = `${tokenKey(token)}:${spreadsheetId}:`;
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
}

async function googleFetch<T>(token: string, url: string, init?: RequestInit): Promise<T> {
  const key = tokenKey(token);
  const method = (init?.method ?? "GET").toUpperCase();
  const spreadsheetId = spreadsheetIdFromUrl(url);
  const cacheKey = spreadsheetId ? `${key}:${spreadsheetId}:${url}` : "";
  if (method === "GET" && cacheKey) {
    const hit = readCache.get(cacheKey);
    if (hit && Date.now() - hit.at < READ_CACHE_MS) {
      if (!hit.text) return {} as T;
      return JSON.parse(hit.text) as T;
    }
  } else {
    dropCachedReads(token, spreadsheetId);
  }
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
      if (method === "GET" && cacheKey) readCache.set(cacheKey, { at: Date.now(), text });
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

async function spreadsheetMeta(token: string, spreadsheetId: string): Promise<{ title: string; sheets: SheetProps[] }> {
  const data = await googleFetch<{
    properties?: { title?: string };
    sheets?: { properties?: { title?: string; sheetId?: number } }[];
  }>(token, `${SHEETS}/${spreadsheetId}?fields=properties.title,sheets.properties(sheetId,title)`);
  return {
    title: data.properties?.title ?? "",
    sheets: (data.sheets ?? []).map((sheet) => ({
      title: sheet.properties?.title ?? "",
      sheetId: sheet.properties?.sheetId ?? 0,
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
  const params = new URLSearchParams();
  for (const title of titles) params.append("ranges", quotedSheet(title));
  params.set("majorDimension", "ROWS");
  try {
    const data = await googleFetch<{ valueRanges?: { values?: unknown[][] }[] }>(
      token,
      `${SHEETS}/${spreadsheetId}/values:batchGet?${params}`,
    );
    titles.forEach((title, index) => {
      found.set(title, gridCells(data.valueRanges?.[index]?.values));
    });
    return found;
  } catch (error) {
    if (!(error instanceof SheetsError) || (error.status !== 400 && error.status !== 413)) throw error;
    for (const title of titles) found.set(title, await readValues(token, spreadsheetId, title));
    return found;
  }
}

function toGrid(values: string[][], fallback: readonly string[]): TabGrid {
  const header = values[0];
  const headers = header && header.length > 0 ? header : [...fallback];
  const rows = values.length > 0 ? values.slice(1) : [];
  return { headers: [...headers], rows: rows.map((row) => [...row]) };
}

interface PreparedWorkbook {
  title: string;
  createdTabs: string[];
  addedHeaders: number;
  sheetIds: Map<string, number>;
  grids: Record<string, TabGrid>;
}

async function prepareWorkbook(token: string, spreadsheetId: string): Promise<PreparedWorkbook> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const titles = meta.sheets.map((sheet) => sheet.title).filter(Boolean);
  const values = await batchRead(token, spreadsheetId, titles);
  const snapshots = titles.map((title) => ({ title, headers: values.get(title)?.[0] ?? [] }));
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
    for (const reply of created.replies ?? []) {
      const props = reply.addSheet?.properties;
      if (!props?.title) continue;
      meta.sheets.push({ title: props.title, sheetId: props.sheetId ?? 0 });
    }
  }
  const writes: { range: string; values: string[][] }[] = [];
  for (const title of plan.createTabs) {
    const headers = REQUIRED_TABS.find((tab) => tab.title === title)?.headers ?? [];
    writes.push({ range: `${quotedSheet(title)}!A1`, values: [[...headers]] });
    values.set(title, [[...headers]]);
  }
  for (const append of plan.appendHeaders) {
    const existing = snapshots.find((sheet) => sheet.title === append.tab)?.headers.length ?? 0;
    writes.push({ range: `${quotedSheet(append.tab)}!${columnLetter(existing)}1`, values: [append.headers] });
    const rows = values.get(append.tab) ?? [];
    const header = [...(rows[0] ?? []), ...append.headers];
    if (rows.length === 0) values.set(append.tab, [header]);
    else {
      rows[0] = header;
      values.set(append.tab, rows);
    }
  }
  await writeRanges(token, spreadsheetId, writes);
  const grids: Record<string, TabGrid> = {};
  for (const tab of REQUIRED_TABS) {
    grids[tab.title] = toGrid(values.get(tab.title) ?? [], tab.headers);
  }
  return {
    title: meta.title,
    createdTabs: plan.createTabs,
    addedHeaders: plan.appendHeaders.reduce((sum, item) => sum + item.headers.length, 0),
    sheetIds: new Map(meta.sheets.map((sheet) => [sheet.title, sheet.sheetId])),
    grids,
  };
}

async function readValues(token: string, spreadsheetId: string, tab: string): Promise<string[][]> {
  const data = await googleFetch<{ values?: unknown[][] }>(
    token,
    `${SHEETS}/${spreadsheetId}/values/${encodeURIComponent(tab)}`,
  );
  return gridCells(data.values);
}

function rowObject(headers: string[], row: string[]): Record<string, string> {
  return Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""]));
}

function tableRows(values: string[][]): Record<string, string>[] {
  if (values.length === 0) return [];
  const headers = values[0] ?? [];
  return values
    .slice(1)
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

async function writeRanges(
  token: string,
  spreadsheetId: string,
  data: { range: string; values: string[][] }[],
): Promise<void> {
  if (data.length === 0) return;
  await googleFetch(token, `${SHEETS}/${spreadsheetId}/values:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ valueInputOption: "RAW", data }),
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
  const prepared = await prepareWorkbook(token, spreadsheetId);
  return { title: prepared.title, createdTabs: prepared.createdTabs, addedHeaders: prepared.addedHeaders };
}

export async function createSpreadsheet(token: string, title: string): Promise<{ spreadsheetId: string; title: string }> {
  const created = await googleFetch<{ spreadsheetId?: string; properties?: { title?: string } }>(token, SHEETS, {
    method: "POST",
    body: JSON.stringify({
      properties: { title },
      sheets: REQUIRED_TABS.map((tab) => ({ properties: { title: tab.title } })),
    }),
  });
  if (!created.spreadsheetId) throw new SheetsError(502);
  const writes = REQUIRED_TABS.map((tab) => ({
    range: `${quotedSheet(tab.title)}!A1`,
    values: [[...tab.headers]],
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
  TAB_NAMES.lines,
  TAB_NAMES.history,
  TAB_NAMES.banks,
] as const;

async function flushGrids(
  token: string,
  spreadsheetId: string,
  sheetIds: Map<string, number>,
  before: Record<string, TabGrid>,
  after: Record<string, TabGrid>,
): Promise<void> {
  const data: { range: string; values: string[][] }[] = [];
  const deletes: { deleteDimension: { range: { sheetId: number; dimension: "ROWS"; startIndex: number; endIndex: number } } }[] = [];
  for (const tab of SYNC_TABS) {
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

export async function syncRecords(
  token: string,
  spreadsheetId: string,
  documents: SyncRecords[],
  createdBy: string,
): Promise<DocumentWriteResult[]> {
  const prepared = await prepareWorkbook(token, spreadsheetId);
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
  if (scope === "ids") {
    const column = await readQuoteDocIdColumn(token, spreadsheetId);
    const fromColumn = column ? quotesFromDocIdColumn(column) : null;
    if (fromColumn) return fromColumn;
  }
  const wanted = scope === "ids" ? [TAB_NAMES.quotes] : [TAB_NAMES.quotes, TAB_NAMES.suppliers];
  const valuesTask = batchRead(token, spreadsheetId, wanted).then(
    (values) => ({ ok: true as const, values }),
    (error: unknown) => ({ ok: false as const, error }),
  );
  const [meta, ownerEmail, valuesResult] = await Promise.all([
    spreadsheetMeta(token, spreadsheetId),
    scope === "ids" ? Promise.resolve("") : readOwner(token, spreadsheetId),
    valuesTask,
  ]);
  const titles = new Set(meta.sheets.map((sheet) => sheet.title));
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

export async function deleteOwnedDocuments(
  token: string,
  spreadsheetId: string,
  docIds: string[],
  createdBy: string,
): Promise<number> {
  const titles = Object.values(TAB_NAMES);
  let removed = 0;
  for (let pass = 0; pass < 2; pass += 1) {
    const meta = await spreadsheetMeta(token, spreadsheetId);
    const grids = await batchRead(token, spreadsheetId, titles);
    const sheets = Object.fromEntries(titles.map((title) => [title, grids.get(title) ?? []]));
    const plan = planOwnedRemoval(sheets, docIds, createdBy);
    if (plan.removed === 0) break;
    removed = plan.removed;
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
  }
  return removed;
}
