export function googleDriveHttpsUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (parsed.hostname !== "drive.google.com" && parsed.hostname !== "docs.google.com") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/** webViewLink / export link → file id for downloads. */
export function driveFileIdFromUrl(url: string): string | null {
  const href = googleDriveHttpsUrl(url);
  if (!href) return null;
  const d = /\/file\/d\/([a-zA-Z0-9_-]+)/.exec(href);
  if (d?.[1]) return d[1];
  const id = /[?&]id=([a-zA-Z0-9_-]+)/.exec(href);
  return id?.[1] ?? null;
}
