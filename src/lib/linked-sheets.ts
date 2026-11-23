export type LinkedSheet = { id: string; title: string };

function sheetListKey(accountId: string) {
  return `lnwcost:sheets:${accountId}`;
}

export function readLinkedSheets(accountId: string): LinkedSheet[] {
  if (typeof window === "undefined" || !accountId) return [];
  try {
    const raw = JSON.parse(localStorage.getItem(sheetListKey(accountId)) ?? "[]") as LinkedSheet[];
    if (!Array.isArray(raw)) return [];
    return raw.filter((row) => row && typeof row.id === "string" && row.id.trim());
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
  if (currentId && !sheets.some((row) => row.id === currentId)) {
    return [{ id: currentId, title: currentId }, ...sheets];
  }
  return sheets;
}