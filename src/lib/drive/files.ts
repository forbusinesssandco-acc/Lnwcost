import { parseDriveId } from "@/lib/sheets/spreadsheet-id";
import { tokenKey } from "@/lib/sheets/quota";

const DRIVE = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const LEGACY_ROOT_FOLDER = "Lnwcost";
const LEGACY_DATA_FOLDER = "ข้อมูลจัดซื้อ";

export class DriveError extends Error {
  constructor(readonly status: number) {
    super("drive_failed");
  }
}

async function driveJson<T>(token: string, url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const text = await response.text();
  if (!response.ok) {
    console.error(JSON.stringify({ drive: response.status, detail: text.slice(0, 200) }));
    throw new DriveError(response.status);
  }
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}

const FOLDER_MARK = "uploads";

async function findFolder(token: string, query: string): Promise<string | null> {
  const params = new URLSearchParams({
    q: `${query} and mimeType='${FOLDER_MIME}' and trashed=false`,
    fields: "files(id)",
    pageSize: "1",
    spaces: "drive",
  });
  const found = await driveJson<{ files?: { id?: string }[] }>(token, `${DRIVE}?${params.toString()}`);
  return found.files?.[0]?.id ?? null;
}

async function rememberFolder(token: string, folderId: string): Promise<void> {
  await driveJson(token, `${DRIVE}/${encodeURIComponent(folderId)}`, {
    method: "PATCH",
    body: JSON.stringify({ appProperties: { lnwcost: FOLDER_MARK } }),
  });
}

const folderListInflight = new Map<string, Promise<{ id: string; name: string }[]>>();

export async function listLnwcostFolders(token: string): Promise<{ id: string; name: string }[]> {
  const key = tokenKey(token);
  const pending = folderListInflight.get(key);
  if (pending) return pending;
  const run = listLnwcostFoldersOnce(token).finally(() => {
    if (folderListInflight.get(key) === run) folderListInflight.delete(key);
  });
  folderListInflight.set(key, run);
  return run;
}

async function listLnwcostFoldersOnce(token: string): Promise<{ id: string; name: string }[]> {
  const params = new URLSearchParams({
    q: `mimeType='${FOLDER_MIME}' and trashed=false`,
    fields: "files(id,name)",
    pageSize: "50",
    spaces: "drive",
  });
  const found = await driveJson<{ files?: { id?: string; name?: string }[] }>(
    token,
    `${DRIVE}?${params.toString()}`,
  );
  return (found.files ?? [])
    .filter((file): file is { id: string; name?: string } => Boolean(file.id))
    .map((file) => ({ id: file.id, name: file.name?.trim() || LEGACY_DATA_FOLDER }));
}

export async function renameDriveFolder(token: string, folderId: string, name: string): Promise<void> {
  await driveJson(token, `${DRIVE}/${encodeURIComponent(folderId)}`, {
    method: "PATCH",
    body: JSON.stringify({ name }),
  });
}

export async function trashDriveFolder(token: string, folderId: string): Promise<void> {
  await driveJson(token, `${DRIVE}/${encodeURIComponent(folderId)}`, {
    method: "PATCH",
    body: JSON.stringify({ trashed: true }),
  });
}

export async function untrashDriveFile(token: string, fileId: string): Promise<void> {
  await driveJson(token, `${DRIVE}/${encodeURIComponent(fileId)}`, {
    method: "PATCH",
    body: JSON.stringify({ trashed: false }),
  });
}

export async function untrashDriveFolder(token: string, folderId: string): Promise<void> {
  await untrashDriveFile(token, folderId);
}

/** Move an uploaded file to Drive trash so it leaves the folder and Home. 404 means it is already gone. */
/** โฟลเดอร์ชุดใบ (สั่งซื้อ/สร้างเปล่า) — ลบทั้งโฟลเดอร์ถ้ามี parent */
export async function trashDriveFileAndParentFolder(token: string, fileId: string): Promise<void> {
  const parent = await getDriveParent(token, fileId);
  if (parent) {
    await trashDriveFolder(token, parent);
    return;
  }
  await trashDriveFile(token, fileId);
}

export async function trashDriveFile(token: string, fileId: string): Promise<void> {
  const response = await fetch(`${DRIVE}/${encodeURIComponent(fileId)}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ trashed: true }),
  });
  if (response.status === 404) return;
  if (!response.ok) {
    const text = await response.text();
    console.error(JSON.stringify({ drive: response.status, detail: text.slice(0, 200) }));
    throw new DriveError(response.status);
  }
}

export async function findLnwcostFolder(token: string): Promise<{ id: string; name: string } | null> {
  const folders = await listLnwcostFolders(token);
  return (
    folders.find((folder) => folder.name === LEGACY_DATA_FOLDER) ??
    folders.find((folder) => folder.name === LEGACY_ROOT_FOLDER) ??
    folders[0] ??
    null
  );
}

export async function ensureLnwcostFolder(token: string): Promise<string> {
  const marked = await findFolder(token, `appProperties has { key='lnwcost' and value='${FOLDER_MARK}' }`);
  if (marked) return marked;
  const named =
    (await findFolder(token, `name='${LEGACY_DATA_FOLDER}'`)) ??
    (await findFolder(token, `name='${LEGACY_ROOT_FOLDER}'`));
  if (named) {
    await rememberFolder(token, named);
    return named;
  }
  const created = await driveJson<{ id?: string }>(token, DRIVE, {
    method: "POST",
    body: JSON.stringify({
      name: LEGACY_DATA_FOLDER,
      mimeType: FOLDER_MIME,
      appProperties: { lnwcost: FOLDER_MARK },
    }),
  });
  if (!created.id) throw new DriveError(502);
  return created.id;
}

export async function uploadToLnwcostFolder(
  token: string,
  file: { name: string; mimeType: string; bytes: Uint8Array; folderId?: string },
): Promise<{ id: string; url: string }> {
  const folderId = file.folderId?.trim();
  if (!folderId) throw new DriveError(400);
  const boundary = "lnwcost_drive_boundary";
  const meta = JSON.stringify({
    name: file.name.slice(0, 200) || "upload",
    parents: [folderId],
  });
  const mime = file.mimeType || "application/octet-stream";
  const head = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`;
  const tail = `\r\n--${boundary}--`;
  const body = new Blob([head, Buffer.from(file.bytes), tail]);
  const response = await fetch(`${UPLOAD}?uploadType=multipart&fields=id,webViewLink`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  const text = await response.text();
  if (!response.ok) {
    console.error(JSON.stringify({ drive: response.status, detail: text.slice(0, 200) }));
    throw new DriveError(response.status);
  }
  const json = JSON.parse(text) as { id?: string; webViewLink?: string };
  if (!json.id) throw new DriveError(502);
  return {
    id: json.id,
    url: json.webViewLink ?? `https://drive.google.com/file/d/${json.id}/view`,
  };
}

export async function getDriveParent(token: string, fileId: string): Promise<string | null> {
  const data = await driveJson<{ parents?: string[] }>(
    token,
    `${DRIVE}/${encodeURIComponent(fileId)}?fields=parents`,
  );
  return data.parents?.[0] ?? null;
}

function sanitizeDriveNameSegment(value: string, maxLen: number): string {
  return value
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function sanitizeDriveName(value: string, maxLen = 80): string {
  if (value.includes("/")) {
    return value
      .split("/")
      .map((part) => sanitizeDriveNameSegment(part, maxLen) || "-")
      .join("/")
      .slice(0, maxLen);
  }
  return sanitizeDriveNameSegment(value, maxLen);
}

/** PO691125-01/ซัพ/เลขใบเสนอ — ช่วงว่างใช้ - */
export function formatPurchaseBundleFolderName(poNumber: string, supplier: string, quoteNumber: string): string {
  const po = sanitizeDriveNameSegment(poNumber.trim(), 48) || "-";
  const supplierPart = sanitizeDriveNameSegment(supplier, 48) || "-";
  const quotePart = sanitizeDriveNameSegment(quoteNumber, 48) || "-";
  return `${po}/${supplierPart}/${quotePart}`.slice(0, 200);
}

/** parentId ว่าง = สร้างที่รากไดรฟ์ของฉัน ไม่ใช่ใต้โฟลเดอร์ข้อมูลจัดซื้อ */
export async function findDriveFolderByName(
  token: string,
  name: string,
): Promise<{ id: string; name: string } | null> {
  const trimmed = sanitizeDriveName(name, 200);
  if (!trimmed) return null;
  const escaped = trimmed.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const params = new URLSearchParams({
    q: `mimeType='${FOLDER_MIME}' and trashed=false and name='${escaped}'`,
    fields: "files(id,name)",
    pageSize: "1",
    spaces: "drive",
  });
  const found = await driveJson<{ files?: { id?: string; name?: string }[] }>(token, `${DRIVE}?${params.toString()}`);
  const hit = found.files?.[0];
  if (!hit?.id) return null;
  return { id: hit.id, name: hit.name?.trim() || trimmed };
}

export async function createDriveFolder(
  token: string,
  name: string,
  parentId?: string,
): Promise<{ id: string; url: string }> {
  const parent = parentId ? parseDriveId(parentId) : null;
  if (parentId?.trim() && !parent) throw new DriveError(400);
  const body: { name: string; mimeType: string; parents?: string[]; appProperties: { lnwcost: string } } = {
    name: sanitizeDriveName(name, 200) || "ซื้อ",
    mimeType: FOLDER_MIME,
    appProperties: { lnwcost: FOLDER_MARK },
  };
  if (parent) body.parents = [parent];
  const created = await driveJson<{ id?: string }>(token, DRIVE, {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!created.id) throw new DriveError(502);
  await rememberFolder(token, created.id);
  return {
    id: created.id,
    url: `https://drive.google.com/drive/folders/${created.id}`,
  };
}

export async function createDriveSubfolder(
  token: string,
  parentId: string,
  name: string,
): Promise<{ id: string; url: string }> {
  return createDriveFolder(token, name, parentId);
}

/** webViewLink / export link → file id for downloads. */
export function driveFileIdFromUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  const d = /\/file\/d\/([a-zA-Z0-9_-]+)/.exec(trimmed);
  if (d?.[1]) return d[1];
  const id = /[?&]id=([a-zA-Z0-9_-]+)/.exec(trimmed);
  return id?.[1] ?? null;
}

/** Folder web link → folder id */
export function driveFolderIdFromUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  const folder = /\/folders\/([a-zA-Z0-9_-]+)/.exec(trimmed);
  return folder?.[1] ?? null;
}

/** PO bundle folders store `{poNumber}.pdf` by convention. */
export async function findPdfInFolderByName(
  token: string,
  folderId: string,
  fileName: string,
): Promise<{ id: string; url: string } | null> {
  const trimmed = fileName.trim();
  const parent = parseDriveId(folderId);
  if (!parent || !trimmed) return null;
  const escaped = trimmed.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const params = new URLSearchParams({
    q: `'${parent}' in parents and name='${escaped}' and mimeType='application/pdf' and trashed=false`,
    fields: "files(id,webViewLink)",
    pageSize: "1",
    spaces: "drive",
  });
  const found = await driveJson<{ files?: { id?: string; webViewLink?: string }[] }>(
    token,
    `${DRIVE}?${params.toString()}`,
  );
  const hit = found.files?.[0];
  if (!hit?.id) return null;
  return {
    id: hit.id,
    url: hit.webViewLink ?? `https://drive.google.com/file/d/${hit.id}/view`,
  };
}

export async function downloadDriveFile(
  token: string,
  fileId: string,
): Promise<{ bytes: Uint8Array; mimeType: string; name: string }> {
  const meta = await driveJson<{ name?: string; mimeType?: string }>(
    token,
    `${DRIVE}/${encodeURIComponent(fileId)}?fields=name,mimeType`,
  );
  const response = await fetch(`${DRIVE}/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new DriveError(response.status);
  const bytes = new Uint8Array(await response.arrayBuffer());
  return {
    bytes,
    mimeType: meta.mimeType || response.headers.get("content-type") || "application/octet-stream",
    name: meta.name?.trim() || "document.pdf",
  };
}

export async function copyDriveFileToFolder(
  token: string,
  fileId: string,
  parentFolderId: string,
  name?: string,
): Promise<{ id: string; url: string }> {
  const created = await driveJson<{ id?: string; webViewLink?: string }>(
    token,
    `${DRIVE}/${encodeURIComponent(fileId)}/copy?fields=id,webViewLink`,
    {
      method: "POST",
      body: JSON.stringify({
        parents: [parentFolderId],
        ...(name ? { name: sanitizeDriveName(name, 200) } : {}),
      }),
    },
  );
  if (!created.id) throw new DriveError(502);
  return {
    id: created.id,
    url: created.webViewLink ?? `https://drive.google.com/file/d/${created.id}/view`,
  };
}
