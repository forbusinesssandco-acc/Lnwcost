import type { LinkedSheet } from "@/lib/linked-sheets";

const FOLDER_DEFAULT_NAME = "Lnwcost";

export function linkedSheetTitle(sheets: LinkedSheet[], spreadsheetId: string): string {
  if (!spreadsheetId) return "ยังไม่เลือกชีต";
  const hit = sheets.find((row) => row.id === spreadsheetId);
  if (hit?.title && hit.title !== hit.id) return hit.title.trim();
  return spreadsheetId;
}

export function driveFolderTitle(
  folders: { id: string; name: string }[],
  pickedFolderId?: string,
): string {
  if (pickedFolderId) {
    const picked = folders.find((row) => row.id === pickedFolderId);
    if (picked?.name) return picked.name;
  }
  const branded = folders.find((row) => row.name === FOLDER_DEFAULT_NAME);
  if (branded) return branded.name;
  if (folders[0]?.name) return folders[0].name;
  return FOLDER_DEFAULT_NAME;
}