import { cachedClientFetch, invalidateClientFetch } from "@/lib/sheets/client-fetch-cache";

export type LinkedSheet = { id: string; title: string };

export type SpreadsheetFileList = {
  files: { id: string; title: string }[];
  trashedIds: string[];
};

const SHEET_FILES_KEY = "sheets:files";

export function sheetOwnerCacheKey(spreadsheetId: string) {
  return `sheet:${spreadsheetId.trim()}:owner`;
}

export function invalidateSheetFileList(): void {
  invalidateClientFetch(SHEET_FILES_KEY);
  invalidateClientFetch(SHEET_FILES_LITE_KEY);
}

/** Owner title for one spreadsheet. Shared by home and settings for 20s. */
export async function fetchSheetOwner(
  spreadsheetId: string,
): Promise<{ title?: string; ownerEmail?: string; error?: string; status: number }> {
  const id = spreadsheetId.trim();
  return cachedClientFetch(sheetOwnerCacheKey(id), async () => {
    const response = await fetch(`/api/sheets/history?spreadsheetId=${encodeURIComponent(id)}&view=owner`);
    const data = (await response.json().catch(() => ({}))) as {
      title?: string;
      ownerEmail?: string;
      error?: string;
    };
    if (!response.ok && response.status !== 404) throw new Error(data.error ?? "owner");
    return { ...data, status: response.status };
  });
}

const SHEET_FILES_LITE_KEY = "sheets:files:lite";

/** Live spreadsheet names. Successful reads are shared for 20s. */
export async function fetchSpreadsheetFiles(
  options: { includeTrashed?: boolean } = {},
): Promise<SpreadsheetFileList | null> {
  const includeTrashed = options.includeTrashed !== false;
  const cacheKey = includeTrashed ? SHEET_FILES_KEY : SHEET_FILES_LITE_KEY;
  return cachedClientFetch(cacheKey, async () => {
    const suffix = includeTrashed ? "" : "?includeTrashed=0";
    const response = await fetch(`/api/sheets/files${suffix}`);
    const data = (await response.json().catch(() => ({}))) as {
      files?: { id: string; title: string }[];
      trashedIds?: string[];
    };
    if (!response.ok || !data.files) throw new Error("sheets");
    return { files: data.files, trashedIds: data.trashedIds ?? [] };
  }).catch(() => null);
}

/** shortcut: multi-file bundle sheets retired — drop from pickers until full schema sheet is linked */
const RETIRED_BUNDLE_SHEET_TITLES = new Set([
  "ใบเสนอราคาคู่ค้า",
  "ใบเสร็จรับเงิน",
  "ใบวางบิล",
  "ใบแจ้งหนี้",
  "ใบกำกับภาษี",
  "ใบเสนอราคา",
  "ใบสั่งซื้อ",
  "บริษัทผู้ใช้",
  "คู่ค้า",
]);

function sheetListKey(accountId: string) {
  return `lnwcost:sheets:${accountId}`;
}

export function bundleLinkedSheetTitle(title: string): string {
  const trimmed = title.trim();
  const sep = trimmed.lastIndexOf(" — ");
  return sep > 0 ? trimmed.slice(sep + 3).trim() : trimmed;
}

export function isRetiredBundleLinkedSheet(title: string): boolean {
  return RETIRED_BUNDLE_SHEET_TITLES.has(bundleLinkedSheetTitle(title));
}

function linkedSheetRowOk(row: unknown): row is LinkedSheet {
  return Boolean(row && typeof row === "object" && typeof (row as LinkedSheet).id === "string" && (row as LinkedSheet).id.trim());
}

export function readLinkedSheets(accountId: string): LinkedSheet[] {
  if (typeof window === "undefined" || !accountId) return [];
  try {
    const raw = JSON.parse(localStorage.getItem(sheetListKey(accountId)) ?? "[]") as LinkedSheet[];
    if (!Array.isArray(raw)) return [];
    const kept = raw.filter(
      (row) => linkedSheetRowOk(row) && !isRetiredBundleLinkedSheet(row.title?.trim() || row.id),
    );
    if (kept.length !== raw.filter(linkedSheetRowOk).length) {
      writeLinkedSheets(accountId, kept);
    }
    return kept;
  } catch {
    return [];
  }
}

export function writeLinkedSheets(accountId: string, sheets: LinkedSheet[]) {
  localStorage.setItem(sheetListKey(accountId), JSON.stringify(sheets));
  window.dispatchEvent(new CustomEvent("lnwcost:sheets", { detail: accountId }));
}

export function rememberSheet(accountId: string, sheet: LinkedSheet) {
  const id = sheet.id.trim();
  if (!accountId || !id) return readLinkedSheets(accountId);
  const previous = readLinkedSheets(accountId);
  const kept = previous.find((row) => row.id === id);
  const incoming = sheet.title.trim();
  const title = incoming && incoming !== id ? incoming : kept?.title || id;
  if (isRetiredBundleLinkedSheet(title)) return previous;
  const next = [{ id, title }, ...previous.filter((row) => row.id !== id)];
  writeLinkedSheets(accountId, next);
  return next;
}

export function forgetSheet(accountId: string, spreadsheetId: string) {
  const next = readLinkedSheets(accountId).filter((row) => row.id !== spreadsheetId);
  writeLinkedSheets(accountId, next);
  return next;
}

export function sheetsForAccount(accountId: string, currentId: string): LinkedSheet[] {
  const sheets = readLinkedSheets(accountId);
  if (!currentId) return sheets;
  const hit = sheets.find((row) => row.id === currentId);
  if (!hit) return sheets;
  return [hit, ...sheets.filter((row) => row.id !== currentId)];
}

/** ชื่อชีตที่ยังอยู่ใน Drive — ไม่นับรายการ local ที่ลบไปแล้ว */
export async function fetchActiveSpreadsheetTitleNames(): Promise<string[] | null> {
  const data = await fetchSpreadsheetFiles({ includeTrashed: false });
  if (!data) return null;
  return data.files
    .map((file) => file.title.trim())
    .filter((title) => title.length > 0 && !isRetiredBundleLinkedSheet(title));
}