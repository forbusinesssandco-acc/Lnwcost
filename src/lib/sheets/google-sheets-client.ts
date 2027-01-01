import { fetchGoogle, GOOGLE_DATA_TIMEOUT_MS, isGoogleApiUrl, isGoogleTimeout } from "@/lib/google-http";
import { gridNeedsForWrites, gridResizeRequests } from "@/lib/sheets/sheet-grid-fit";
import { holdQuota, paceSheetsCall, retryDelayMs, tokenKey } from "@/lib/sheets/quota";

export const SHEETS_V4 = "https://sheets.googleapis.com/v4/spreadsheets";
export const DRIVE_V3 = "https://www.googleapis.com/drive/v3/files";
export const SHEET_MIME = "application/vnd.google-apps.spreadsheet";
export const KIND_SHEET_MARK = "lnwcostSheetKind";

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

const READ_RETRYABLE = new Set([429, 500, 502, 503, 504]);
const WRITE_RETRYABLE = new Set([429, 500, 503]);
const APPEND_RETRYABLE = new Set([429]);
const READ_CACHE_MS = 20_000;
const readCache = new Map<string, { at: number; text: string }>();
const readInflight = new Map<string, Promise<unknown>>();
const readEpoch = new Map<string, number>();

export type HistoryScope = "full" | "ids";

export interface HistoryTables {
  title: string;
  ownerEmail: string;
  quotes: Record<string, string>[];
  suppliers: Record<string, string>[];
}

export const HISTORY_CACHE_MS = 15_000;
export const historyCache = new Map<string, { at: number; value: HistoryTables }>();
export const historyInflight = new Map<string, Promise<HistoryTables>>();
export const historyEpoch = new Map<string, number>();
export const catalogEpoch = new Map<string, number>();
export const issuedCatalogCache = new Map<string, { at: number; value: Record<string, string>[] }>();
export const issuedCatalogInflight = new Map<string, Promise<Record<string, string>[]>>();
export const ISSUED_CATALOG_CACHE_MS = 20_000;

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
  for (const cacheKey of [...issuedCatalogCache.keys()]) {
    if (cacheKey.startsWith(prefix)) issuedCatalogCache.delete(cacheKey);
  }
  for (const cacheKey of [...issuedCatalogInflight.keys()]) {
    if (cacheKey.startsWith(prefix)) issuedCatalogInflight.delete(cacheKey);
  }
}

function dropGoogleReads(token: string): void {
  const prefix = `${tokenKey(token)}:g:`;
  readEpoch.set(prefix, (readEpoch.get(prefix) ?? 0) + 1);
  for (const cacheKey of readCache.keys()) {
    if (cacheKey.startsWith(prefix)) readCache.delete(cacheKey);
  }
}

function googleReadCache(token: string, url: string): { cacheKey: string; epochPrefix: string } {
  const key = tokenKey(token);
  const spreadsheetId = spreadsheetIdFromUrl(url);
  if (spreadsheetId) {
    return { cacheKey: `${key}:${spreadsheetId}:${url}`, epochPrefix: `${key}:${spreadsheetId}:` };
  }
  // Drive list/get ไม่มีรหัสชีตใน URL — แคชชุดเดียวกับชีต กันยิงซ้ำตอนเปิดโปรเจกต์
  if (url.startsWith("https://www.googleapis.com/")) {
    return { cacheKey: `${key}:g:${url}`, epochPrefix: `${key}:g:` };
  }
  return { cacheKey: "", epochPrefix: "" };
}

export async function googleFetch<T>(token: string, url: string, init?: RequestInit, bypassCache = false): Promise<T> {
  if (!isGoogleApiUrl(url)) throw new SheetsError(400);
  const key = tokenKey(token);
  const method = (init?.method ?? "GET").toUpperCase();
  const spreadsheetId = spreadsheetIdFromUrl(url);
  const { cacheKey, epochPrefix } = googleReadCache(token, url);
  if (method === "GET" && cacheKey && !bypassCache) {
    const hit = readCache.get(cacheKey);
    if (hit && Date.now() - hit.at < READ_CACHE_MS) {
      if (!hit.text) return {} as T;
      return JSON.parse(hit.text) as T;
    }
    const pending = readInflight.get(`${cacheKey}#${readEpoch.get(epochPrefix) ?? 0}`);
    if (pending) return pending as Promise<T>;
  } else if (method !== "GET") {
    dropCachedReads(token, spreadsheetId);
    if (!spreadsheetId) dropGoogleReads(token);
  }
  const epoch = epochPrefix ? (readEpoch.get(epochPrefix) ?? 0) : 0;
  const retryable = method === "GET" ? READ_RETRYABLE : url.includes(":append?") ? APPEND_RETRYABLE : WRITE_RETRYABLE;
  const run = (async (): Promise<T> => {
    let lastStatus = 502;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await paceSheetsCall(key);
      let response: Response;
      try {
        response = await fetchGoogle(
          url,
          {
            ...init,
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
              ...(init?.headers ?? {}),
            },
          },
          GOOGLE_DATA_TIMEOUT_MS,
        );
      } catch (error) {
        if (isGoogleTimeout(error) || method !== "GET" || attempt === 3) throw new SheetsError(502);
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs(attempt, null)));
        continue;
      }
      const text = await response.text();
      if (response.ok) {
        if (method === "GET" && cacheKey && !bypassCache && (readEpoch.get(epochPrefix) ?? 0) === epoch) {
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
      if (!retryable.has(response.status) || attempt === 3) {
        console.error(JSON.stringify({ sheets: response.status }));
        throw new SheetsError(response.status);
      }
      const retryAfter = response.headers.get("Retry-After");
      const wait = Math.max(retryDelayMs(attempt, retryAfter), response.status === 429 && !retryAfter ? 8_000 : 0);
      if (response.status === 429) holdQuota(key, wait);
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
    throw new SheetsError(lastStatus);
  })();
  if (method === "GET" && cacheKey && !bypassCache) {
    const inflightKey = `${cacheKey}#${epoch}`;
    readInflight.set(inflightKey, run);
    void run
      .finally(() => {
        if (readInflight.get(inflightKey) === run) readInflight.delete(inflightKey);
      })
      .catch(() => undefined);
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

export async function spreadsheetMeta(
  token: string,
  spreadsheetId: string,
): Promise<{ title: string; sheets: SheetProps[] }> {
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
    `${SHEETS_V4}/${spreadsheetId}?fields=properties.title,sheets.properties(sheetId,title,gridProperties(columnCount,rowCount))`,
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

export function gridCells(values: unknown[] | undefined): string[][] {
  if (!Array.isArray(values)) return [];
  return values.map((row) => (Array.isArray(row) ? row : []).map((cell) => String(cell ?? "")));
}

export async function readValues(token: string, spreadsheetId: string, tab: string, fresh = false): Promise<string[][]> {
  const range = encodeURIComponent(`${quotedSheet(tab)}!A:ZZ`);
  const data = await googleFetch<{ values?: unknown[][] }>(token, `${SHEETS_V4}/${spreadsheetId}/values/${range}`, undefined, fresh);
  return gridCells(data.values);
}

/** One values.batchGet. Ranges are A1, already quoted when the title needs it. */
export async function batchGetRanges(
  token: string,
  spreadsheetId: string,
  ranges: string[],
): Promise<string[][][]> {
  if (ranges.length === 0) return [];
  const params = new URLSearchParams();
  for (const range of ranges) params.append("ranges", range);
  params.set("majorDimension", "ROWS");
  const data = await googleFetch<{ valueRanges?: { values?: unknown[][] }[] }>(
    token,
    `${SHEETS_V4}/${spreadsheetId}/values:batchGet?${params}`,
  );
  return ranges.map((_, index) => gridCells(data.valueRanges?.[index]?.values));
}

export async function batchRead(
  token: string,
  spreadsheetId: string,
  titles: string[],
  render?: "FORMULA",
): Promise<Map<string, string[][]>> {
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
  for (const title of wanted) params.append("ranges", render ? quotedSheet(title) : `${quotedSheet(title)}!A:ZZ`);
  if (render) params.set("valueRenderOption", render);
  params.set("majorDimension", "ROWS");
  try {
    const data = await googleFetch<{ valueRanges?: { values?: unknown[][] }[] }>(
      token,
      `${SHEETS_V4}/${spreadsheetId}/values:batchGet?${params}`,
    );
    wanted.forEach((title, index) => {
      found.set(title, gridCells(data.valueRanges?.[index]?.values));
    });
    return found;
  } catch (error) {
    if (!(error instanceof SheetsError) || (error.status !== 400 && error.status !== 413)) throw error;
    if (render) throw error;
    for (const title of wanted) found.set(title, await readValues(token, spreadsheetId, title));
    return found;
  }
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
  await googleFetch(token, `${SHEETS_V4}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ requests }),
  });
}

export async function writeRanges(
  token: string,
  spreadsheetId: string,
  data: { range: string; values: string[][] }[],
  valueInputOption: SheetsValueInputOption = "RAW",
): Promise<void> {
  if (data.length === 0) return;
  await ensureGridFitsWrites(token, spreadsheetId, data);
  await googleFetch(token, `${SHEETS_V4}/${spreadsheetId}/values:batchUpdate`, {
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
  await googleFetch(token, `${SHEETS_V4}/${spreadsheetId}:batchUpdate`, {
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

/** Drive file search for spreadsheets — paginated */
export async function listDriveSpreadsheetsByQuery(
  token: string,
  q: string,
): Promise<{ id: string; title: string }[]> {
  const out: { id: string; title: string }[] = [];
  const seen = new Set<string>();
  let pageToken = "";
  do {
    const params = new URLSearchParams({
      q,
      fields: "nextPageToken,files(id,name)",
      pageSize: "100",
      spaces: "drive",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const data = await googleFetch<{
      files?: { id?: string; name?: string }[];
      nextPageToken?: string;
    }>(token, `${DRIVE_V3}?${params.toString()}`);
    for (const file of data.files ?? []) {
      const id = file.id?.trim() ?? "";
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push({ id, title: file.name?.trim() || "ชีต" });
    }
    pageToken = data.nextPageToken ?? "";
  } while (pageToken);
  return out;
}

export async function listAppSpreadsheets(
  token: string,
  trashed = false,
): Promise<{ id: string; title: string }[]> {
  const out: { id: string; title: string }[] = [];
  let pageToken = "";
  do {
    const params = new URLSearchParams({
      q: `mimeType='application/vnd.google-apps.spreadsheet' and trashed=${trashed ? "true" : "false"}`,
      fields: "nextPageToken,files(id,name)",
      pageSize: "100",
      spaces: "drive",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const data = await googleFetch<{
      files?: { id?: string; name?: string }[];
      nextPageToken?: string;
    }>(token, `${DRIVE_V3}?${params.toString()}`);
    for (const file of data.files ?? []) {
      if (!file.id) continue;
      out.push({ id: file.id, title: file.name?.trim() || "ชีต" });
    }
    pageToken = data.nextPageToken ?? "";
  } while (pageToken);
  return out;
}

export async function trashSpreadsheet(token: string, spreadsheetId: string): Promise<void> {
  await googleFetch(token, `${DRIVE_V3}/${encodeURIComponent(spreadsheetId)}`, {
    method: "PATCH",
    body: JSON.stringify({ trashed: true }),
  });
}

export async function renameSpreadsheet(token: string, spreadsheetId: string, title: string): Promise<void> {
  await googleFetch(token, `${SHEETS_V4}/${spreadsheetId}:batchUpdate`, {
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
      `${DRIVE_V3}/${spreadsheetId}?fields=owners(emailAddress)`,
    );
    return data.owners?.[0]?.emailAddress ?? "";
  } catch {
    return "";
  }
}

export async function spreadsheetFileLive(token: string, fileId: string): Promise<boolean> {
  try {
    const file = await googleFetch<{ mimeType?: string; trashed?: boolean }>(
      token,
      `${DRIVE_V3}/${encodeURIComponent(fileId)}?fields=mimeType,trashed`,
    );
    return file.mimeType === SHEET_MIME && !file.trashed;
  } catch (error) {
    if (error instanceof SheetsError && (error.status === 404 || error.status === 400)) return false;
    throw error;
  }
}
