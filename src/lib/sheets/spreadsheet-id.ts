/** Google Drive file and folder ids. */
export const DRIVE_ID = /^[a-zA-Z0-9_-]{10,128}$/;

export function parseDriveId(input: string): string | null {
  const trimmed = input.trim();
  return DRIVE_ID.test(trimmed) ? trimmed : null;
}

/** Sheet id parsing with no Node crypto — safe to import from client UI. */
export function parseSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  const fromUrl = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (fromUrl?.[1] && fromUrl[1].length >= 20) return fromUrl[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}
