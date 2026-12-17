import { parseSpreadsheetId } from "@/lib/sheets/spreadsheet-id";

export const GOOGLE_DRIVE_HOME = "https://drive.google.com/drive/my-drive";

/** shortcut: browser must have this account signed in; cannot override Chrome’s default session alone */
export function googleUrlForSignedInAccount(url: string, email: string): string {
  const trimmed = email.trim();
  if (!trimmed) return url;
  try {
    const parsed = new URL(url);
    parsed.searchParams.set("authuser", trimmed);
    return parsed.toString();
  } catch {
    return url;
  }
}

/** Open Google product as the app session account (chooser + authuser on continue). */
export function googleExternalAccountOpenUrl(url: string, email: string): string {
  const trimmed = email.trim();
  if (!trimmed) return url;
  const continueUrl = googleUrlForSignedInAccount(url, trimmed);
  const chooser = new URL("https://accounts.google.com/AccountChooser");
  chooser.searchParams.set("Email", trimmed);
  chooser.searchParams.set("continue", continueUrl);
  return chooser.toString();
}

export function googleSpreadsheetEditUrl(spreadsheetId: string): string | null {
  const id = parseSpreadsheetId(spreadsheetId);
  return id ? `https://docs.google.com/spreadsheets/d/${id}/edit` : null;
}

export function preferredLnwcostDriveBaseUrl(
  folders: { id: string; name: string; url?: string }[],
): string {
  if (folders.length === 0) return GOOGLE_DRIVE_HOME;
  const picked = folders[0];
  const fromApi = picked?.url?.trim();
  if (fromApi) return fromApi;
  if (picked?.id) return `https://drive.google.com/drive/folders/${picked.id}`;
  return GOOGLE_DRIVE_HOME;
}

export function preferredLnwcostDriveUrl(
  folders: { id: string; name: string; url?: string }[],
  email = "",
): string {
  return googleExternalAccountOpenUrl(preferredLnwcostDriveBaseUrl(folders), email);
}