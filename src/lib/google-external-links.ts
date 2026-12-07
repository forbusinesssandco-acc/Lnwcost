import { parseSpreadsheetId } from "@/lib/sheets/spreadsheet-id";

export const GOOGLE_DRIVE_HOME = "https://drive.google.com/drive/my-drive";

const LEGACY_DRIVE_FOLDER_NAME = "Lnwcost";

export function googleSpreadsheetEditUrl(spreadsheetId: string): string | null {
  const id = parseSpreadsheetId(spreadsheetId);
  return id ? `https://docs.google.com/spreadsheets/d/${id}/edit` : null;
}

export function preferredLnwcostDriveUrl(
  folders: { id: string; name: string; url?: string }[],
): string {
  if (folders.length === 0) return GOOGLE_DRIVE_HOME;
  const legacy = folders.find((row) => row.name === LEGACY_DRIVE_FOLDER_NAME);
  const picked = legacy ?? folders[0];
  const fromApi = picked?.url?.trim();
  if (fromApi) return fromApi;
  if (picked?.id) return `https://drive.google.com/drive/folders/${picked.id}`;
  return GOOGLE_DRIVE_HOME;
}