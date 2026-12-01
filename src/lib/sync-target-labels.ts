import type { LinkedSheet } from "@/lib/linked-sheets";
import { parseSpreadsheetId } from "@/lib/sheets/spreadsheet-id";
import { defaultSheetBase } from "@/lib/sheet-title";

const LEGACY_FOLDER_NAME = "Lnwcost";

/** ป้ายที่เป็นแค่รหัสชีต — ไม่โชว์ใน UI */
export function isOpaqueSpreadsheetLabel(label: string): boolean {
  const trimmed = label.trim();
  if (!trimmed) return true;
  if (trimmed === trimmed.toLowerCase() && trimmed.length >= 32) return true;
  return Boolean(parseSpreadsheetId(trimmed));
}

export function linkedSheetTitle(
  sheets: LinkedSheet[],
  spreadsheetId: string,
  resolvedTitle?: string,
): string {
  const resolved = resolvedTitle?.trim();
  if (resolved && !isOpaqueSpreadsheetLabel(resolved)) return resolved;
  if (!spreadsheetId) return "ยังไม่เลือกชีต";
  const hit = sheets.find((row) => row.id === spreadsheetId);
  const title = hit?.title?.trim();
  if (hit && title && title !== hit.id && !isOpaqueSpreadsheetLabel(title)) return title;
  return defaultSheetBase();
}

export function driveFolderTitle(
  folders: { id: string; name: string }[],
  pickedFolderId?: string,
): string {
  if (pickedFolderId) {
    const picked = folders.find((row) => row.id === pickedFolderId);
    if (picked?.name) return picked.name;
  }
  if (folders.length === 0) return "";
  const legacy = folders.find((row) => row.name === LEGACY_FOLDER_NAME);
  if (legacy) return legacy.name;
  if (folders[0]?.name) return folders[0].name;
  return "";
}