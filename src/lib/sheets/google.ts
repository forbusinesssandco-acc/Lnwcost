import { REQUIRED_TABS, TAB_NAMES } from "@/constants/sheets";
import { uniqueSheetTitle } from "@/lib/sheet-title";
import { planSheetHeal } from "@/lib/sheets/heal";
import { applyDocument, cloneGrids, planTabFlush, type TabGrid } from "@/lib/sheets/mutate";
import { paceSheetsCall, retryDelayMs, tokenKey } from "@/lib/sheets/quota";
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

async function googleFetch<T>(token: string, url: string, init?: RequestInit): Promise<T> {
  const key = tokenKey(token);
  let lastStatus = 502;
  for (let attempt = 0; attempt < 5; attempt += 1) {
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
      if (!text) return {} as T;
      try {
        return JSON.parse(text) as T;
      } catch {
        throw new SheetsError(502);
      }
    }
    lastStatus = response.status;
    if (!RETRYABLE.has(response.status) || attempt === 4) {
      console.error(JSON.stringify({ sheets: response.status, detail: text.slice(0, 200) }));
      throw new SheetsError(response.status);
    }
    await new Promise((resolve) => setTimeout(resolve, retryDelayMs(attempt, response.headers.get("Retry-After"))));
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
  const values = await readValues(token, spreadsheetId, tab);
  if (values.length === 0) return [];
  const headers = values[0] ?? [];
  return values.slice(1).filter((row) => row.some((cell) => cell.trim() !== "")).map((row) => rowObject(headers, row));
}

async function deleteRows(
  token: string,
  spreadsheetId: string,
  tab: string,
  shouldDelete: (row: Record<string, string>) => boolean,
): Promise<void> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const sheet = meta.sheets.find((item) => item.title === tab);
  if (!sheet) return;
  const values = await readValues(token, spreadsheetId, tab);
  const headers = values[0] ?? [];
  const indexes = values
    .slice(1)
    .map((row, index) => ({ index: index + 1, row: rowObject(headers, row) }))
    .filter((item) => shouldDelete(item.row))
    .map((item) => item.index)
    .sort((left, right) => right - left);
  if (indexes.length === 0) return;
  await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: indexes.map((index) => ({
        deleteDimension: {
          range: { sheetId: sheet.sheetId, dimension: "ROWS", startIndex: index, endIndex: index + 1 },
        },
      })),
    }),
  });
}

export async function deleteOwnedDocuments(
  token: string,
  spreadsheetId: string,
  docIds: string[],
  createdBy: string,
): Promise<number> {
  const quotes = await readTable(token, spreadsheetId, "quotes_and_bills");
  const owned = quotes.filter((row) => docIds.includes(row.doc_id ?? "") && row.created_by === createdBy);
  const allowed = new Set(owned.map((row) => row.doc_id ?? "").filter(Boolean));
  if (allowed.size === 0) return 0;
  const supplierIds = new Set(owned.map((row) => row.supplier_id ?? "").filter(Boolean));
  const match = (row: Record<string, string>) => allowed.has(row.doc_id ?? "");
  await deleteRows(token, spreadsheetId, "price_history", match);
  await deleteRows(token, spreadsheetId, "line_items", match);
  await deleteRows(token, spreadsheetId, "bank_accounts", match);
  await deleteRows(token, spreadsheetId, "quotes_and_bills", match);

  const remaining = await readTable(token, spreadsheetId, "quotes_and_bills");
  const stillUsed = new Set(remaining.map((row) => row.supplier_id ?? "").filter(Boolean));
  await deleteRows(
    token,
    spreadsheetId,
    "suppliers",
    (row) => supplierIds.has(row.supplier_id ?? "") && !stillUsed.has(row.supplier_id ?? ""),
  );
  return allowed.size;
}
