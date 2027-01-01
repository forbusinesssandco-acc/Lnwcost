import {
  DRIVE_ATTACHED_PO_MARK,
  LNWCOST_MARKED_DRIVE_FOLDER_KINDS,
} from "@/constants/drive-folders";
import { fetchGoogle, GOOGLE_DATA_TIMEOUT_MS, GOOGLE_MEDIA_TIMEOUT_MS, isGoogleTimeout } from "@/lib/google-http";
import { issuedDocDrivePdfFileName, issuedDocDrivePdfNameMatches } from "@/lib/po/drive-pdf-name";
import { parseDriveId } from "@/lib/sheets/spreadsheet-id";
import { DRIVE_DOWNLOAD_BYTES_MAX, readBytesLimited } from "@/lib/resource-limits";
import { retryDelayMs, tokenKey } from "@/lib/sheets/quota";

const DRIVE = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const DRIVE_READ_CACHE_MS = 3_000;
const DRIVE_READ_RETRYABLE = new Set([429, 500, 502, 503, 504]);
const driveReadCache = new Map<string, { at: number; text: string }>();
const driveReadInflight = new Map<string, Promise<string>>();

export class DriveError extends Error {
  constructor(readonly status: number) {
    super("drive_failed");
  }
}

function dropDriveReads(token: string): void {
  const prefix = `${tokenKey(token)}:`;
  for (const cacheKey of driveReadCache.keys()) {
    if (cacheKey.startsWith(prefix)) driveReadCache.delete(cacheKey);
  }
}

async function driveResponse(
  token: string,
  url: string,
  init: RequestInit | undefined,
  timeoutMs: number,
): Promise<Response> {
  const method = (init?.method ?? "GET").toUpperCase();
  const retryable = method === "GET" ? DRIVE_READ_RETRYABLE : new Set([429]);
  let lastStatus = 502;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    let response: Response;
    try {
      response = await fetchGoogle(
        url,
        {
          ...init,
          headers: {
            Authorization: `Bearer ${token}`,
            ...(init?.headers ?? {}),
          },
        },
        timeoutMs,
      );
    } catch (error) {
      if (isGoogleTimeout(error) || method !== "GET" || attempt === 3) throw new DriveError(502);
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs(attempt, null)));
      continue;
    }
    if (response.ok) return response;
    lastStatus = response.status;
    await response.text();
    if (!retryable.has(response.status) || attempt === 3) {
      console.error(JSON.stringify({ drive: response.status }));
      throw new DriveError(response.status);
    }
    const wait = retryDelayMs(attempt, response.headers.get("Retry-After"));
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
  throw new DriveError(lastStatus);
}

async function driveJson<T>(token: string, url: string, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? "GET").toUpperCase();
  const headers = { "Content-Type": "application/json", ...(init?.headers ?? {}) };
  if (method !== "GET") {
    dropDriveReads(token);
    const response = await driveResponse(token, url, { ...init, headers }, GOOGLE_DATA_TIMEOUT_MS);
    const text = await response.text();
    if (!text) return {} as T;
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new DriveError(502);
    }
  }
  const cacheKey = `${tokenKey(token)}:${url}`;
  const hit = driveReadCache.get(cacheKey);
  if (hit && Date.now() - hit.at < DRIVE_READ_CACHE_MS) {
    if (!hit.text) return {} as T;
    return JSON.parse(hit.text) as T;
  }
  const pending = driveReadInflight.get(cacheKey);
  const run =
    pending ??
    (async () => {
      const response = await driveResponse(token, url, { ...init, method: "GET", headers }, GOOGLE_DATA_TIMEOUT_MS);
      const text = await response.text();
      driveReadCache.set(cacheKey, { at: Date.now(), text });
      return text;
    })();
  if (!pending) {
    driveReadInflight.set(cacheKey, run);
    void run.finally(() => {
      if (driveReadInflight.get(cacheKey) === run) driveReadInflight.delete(cacheKey);
    }).catch(() => undefined);
  }
  const text = await run;
  if (!text) return {} as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new DriveError(502);
  }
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

async function rememberFolder(token: string, folderId: string, kind?: string): Promise<void> {
  const appProperties: Record<string, string> = { lnwcost: FOLDER_MARK };
  if (kind) appProperties.lnwcostKind = kind;
  await driveJson(token, `${DRIVE}/${encodeURIComponent(folderId)}`, {
    method: "PATCH",
    body: JSON.stringify({ appProperties }),
  });
}

const folderListInflight = new Map<string, Promise<LnwcostDriveFolder[]>>();

export type LnwcostDriveFolder = { id: string; name: string; kind?: string };

export async function listLnwcostFolders(token: string): Promise<LnwcostDriveFolder[]> {
  const key = tokenKey(token);
  const pending = folderListInflight.get(key);
  if (pending) return pending;
  const run = listLnwcostFoldersOnce(token).finally(() => {
    if (folderListInflight.get(key) === run) folderListInflight.delete(key);
  });
  folderListInflight.set(key, run);
  return run;
}

export function lnwcostKindFoldersDriveQuery(): string {
  const byKind = LNWCOST_MARKED_DRIVE_FOLDER_KINDS.map(
    (kind) => `appProperties has { key='lnwcostKind' and value='${kind}' }`,
  );
  return `mimeType='${FOLDER_MIME}' and trashed=false and (${byKind.join(" or ")})`;
}

/** โฟลเดอร์ที่ประทับ lnwcostKind — ตรงกับรายการใน Drive ของ Lnwcost */
async function listLnwcostFoldersOnce(token: string): Promise<LnwcostDriveFolder[]> {
  const params = new URLSearchParams({
    q: lnwcostKindFoldersDriveQuery(),
    fields: "files(id,name,appProperties)",
    pageSize: "50",
    spaces: "drive",
    orderBy: "name",
  });
  const found = await driveJson<{
    files?: { id?: string; name?: string; appProperties?: { lnwcostKind?: string } }[];
  }>(token, `${DRIVE}?${params.toString()}`);
  return (found.files ?? [])
    .filter((file): file is { id: string; name?: string; appProperties?: { lnwcostKind?: string } } =>
      Boolean(file.id),
    )
    .map((file) => {
      const kind = file.appProperties?.lnwcostKind?.trim();
      return { id: file.id, name: file.name?.trim() || "โฟลเดอร์", ...(kind ? { kind } : {}) };
    });
}

export async function renameDriveFolder(token: string, folderId: string, name: string): Promise<void> {
  await driveJson(token, `${DRIVE}/${encodeURIComponent(folderId)}`, {
    method: "PATCH",
    body: JSON.stringify({ name }),
  });
}

export async function trashDriveFolder(token: string, folderId: string): Promise<void> {
  const meta = await driveJson<{ appProperties?: { lnwcostKind?: string } }>(
    token,
    `${DRIVE}/${encodeURIComponent(folderId)}?fields=appProperties`,
  ).catch(() => null);
  if (meta?.appProperties?.lnwcostKind) return;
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

export async function trashDriveFile(token: string, fileId: string): Promise<void> {
  try {
    await driveJson(token, `${DRIVE}/${encodeURIComponent(fileId)}`, {
      method: "PATCH",
      body: JSON.stringify({ trashed: true }),
    });
  } catch (error) {
    if (error instanceof DriveError && error.status === 404) return;
    throw error;
  }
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
  dropDriveReads(token);
  const response = await driveResponse(
    token,
    `${UPLOAD}?uploadType=multipart&fields=id,webViewLink`,
    {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body,
    },
    GOOGLE_MEDIA_TIMEOUT_MS,
  );
  const text = await response.text();
  let json: { id?: string; webViewLink?: string };
  try {
    json = JSON.parse(text) as { id?: string; webViewLink?: string };
  } catch {
    throw new DriveError(502);
  }
  if (!json.id) throw new DriveError(502);
  return {
    id: json.id,
    url: json.webViewLink ?? `https://drive.google.com/file/d/${json.id}/view`,
  };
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

async function folderIsLive(token: string, folderId: string): Promise<boolean> {
  try {
    const file = await driveJson<{ mimeType?: string; trashed?: boolean }>(
      token,
      `${DRIVE}/${encodeURIComponent(folderId)}?fields=mimeType,trashed`,
    );
    return file.mimeType === FOLDER_MIME && !file.trashed;
  } catch (error) {
    if (error instanceof DriveError && (error.status === 404 || error.status === 400)) return false;
    throw error;
  }
}

/** โฟลเดอร์ชนิดเอกสาร: ใช้รหัสที่จำไว้ แม้ถูกเปลี่ยนชื่อหรือย้าย ไม่มีแล้วค่อยหาจากเครื่องหมายชนิด */
export async function resolveIssuedKindFolder(
  token: string,
  kind: string,
  title: string,
  preferredId?: string,
): Promise<{ id: string; url: string; name: string }> {
  const preferred = preferredId ? parseDriveId(preferredId) : null;
  if (preferred && (await folderIsLive(token, preferred))) {
    await rememberFolder(token, preferred, kind);
    return { id: preferred, url: `https://drive.google.com/drive/folders/${preferred}`, name: title };
  }
  const marked = await findFolder(
    token,
    `appProperties has { key='lnwcostKind' and value='${kind}' }`,
  );
  if (marked) {
    return { id: marked, url: `https://drive.google.com/drive/folders/${marked}`, name: title };
  }
  return createDriveFolder(token, title, undefined, kind);
}

export async function createDriveFolder(
  token: string,
  name: string,
  parentId?: string,
  kind?: string,
): Promise<{ id: string; url: string; name: string }> {
  const parent = parentId ? parseDriveId(parentId) : null;
  if (parentId?.trim() && !parent) throw new DriveError(400);
  const folderName = sanitizeDriveName(name, 200) || "ซื้อ";
  const appProperties: Record<string, string> = { lnwcost: FOLDER_MARK };
  if (kind) appProperties.lnwcostKind = kind;
  const body: { name: string; mimeType: string; parents?: string[]; appProperties: Record<string, string> } = {
    name: folderName,
    mimeType: FOLDER_MIME,
    appProperties,
  };
  if (parent) body.parents = [parent];
  const created = await driveJson<{ id?: string }>(token, DRIVE, {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!created.id) throw new DriveError(502);
  await rememberFolder(token, created.id, kind);
  return {
    id: created.id,
    name: folderName,
    url: `https://drive.google.com/drive/folders/${created.id}`,
  };
}

function googleDriveHttpsUrl(url: string): string | null {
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

/** Folder web link → folder id */
export function driveFolderIdFromUrl(url: string): string | null {
  const href = googleDriveHttpsUrl(url);
  if (!href) return null;
  const folder = /\/folders\/([a-zA-Z0-9_-]+)/.exec(href);
  return folder?.[1] ?? null;
}

/** PDF whose name is `{docNumber}.pdf` or `{docNumber} (คู่สัญญา).pdf`. */
export async function findIssuedDocPdfInFolder(
  token: string,
  folderId: string,
  docNumber: string,
): Promise<{ id: string; url: string } | null> {
  const bare = issuedDocDrivePdfFileName(docNumber);
  if (!docNumber.trim()) return null;
  const exact = await findPdfInFolderByName(token, folderId, bare);
  if (exact) return exact;
  const parent = parseDriveId(folderId);
  if (!parent) return null;
  const stem = docNumber.trim().replace(/\.pdf$/i, "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const params = new URLSearchParams({
    q: `'${parent}' in parents and name contains '${stem}' and mimeType='application/pdf' and trashed=false`,
    fields: "nextPageToken,files(id,name,webViewLink)",
    pageSize: "10",
    spaces: "drive",
  });
  let pageToken = "";
  for (;;) {
    if (pageToken) params.set("pageToken", pageToken);
    const found = await driveJson<{
      files?: { id?: string; name?: string; webViewLink?: string }[];
      nextPageToken?: string;
    }>(token, `${DRIVE}?${params.toString()}`);
    const hit = found.files?.find(
      (file) => file.id && file.name && issuedDocDrivePdfNameMatches(file.name, docNumber),
    );
    if (hit?.id) {
      return {
        id: hit.id,
        url: hit.webViewLink ?? `https://drive.google.com/file/d/${hit.id}/view`,
      };
    }
    const next = found.nextPageToken ?? "";
    if (!next || next === pageToken) return null;
    pageToken = next;
  }
}

/** โฟลเดอร์ที่ประทับ lnwcostKind — ค้นครั้งเดียวแทนการหาทีละชนิด */
export async function listLnwcostFolderIdsByKind(token: string): Promise<Map<string, string>> {
  const params = new URLSearchParams({
    q: lnwcostKindFoldersDriveQuery(),
    fields: "files(id,appProperties)",
    pageSize: "50",
    spaces: "drive",
  });
  const found = await driveJson<{ files?: { id?: string; appProperties?: { lnwcostKind?: string } }[] }>(
    token,
    `${DRIVE}?${params.toString()}`,
  );
  const byKind = new Map<string, string>();
  for (const file of found.files ?? []) {
    const id = file.id?.trim() ?? "";
    const kind = file.appProperties?.lnwcostKind?.trim() ?? "";
    if (id && kind && !byKind.has(kind)) byKind.set(kind, id);
  }
  return byKind;
}

export async function listPdfFilesInFolderDetailed(
  token: string,
  folderId: string,
): Promise<{ id: string; name: string; url: string; attachedPo?: string }[]> {
  const parent = parseDriveId(folderId);
  if (!parent) return [];
  const out: { id: string; name: string; url: string; attachedPo?: string }[] = [];
  const params = new URLSearchParams({
    q: `'${parent}' in parents and mimeType='application/pdf' and trashed=false`,
    fields: "nextPageToken,files(id,name,webViewLink,appProperties)",
    pageSize: "100",
    spaces: "drive",
  });
  let pageToken = "";
  for (;;) {
    if (pageToken) params.set("pageToken", pageToken);
    const found = await driveJson<{
      files?: {
        id?: string;
        name?: string;
        webViewLink?: string;
        appProperties?: Record<string, string>;
      }[];
      nextPageToken?: string;
    }>(token, `${DRIVE}?${params.toString()}`);
    for (const file of found.files ?? []) {
      if (!file.id || !file.name?.trim()) continue;
      out.push({
        id: file.id,
        name: file.name.trim(),
        url: file.webViewLink ?? `https://drive.google.com/file/d/${file.id}/view`,
        attachedPo: file.appProperties?.[DRIVE_ATTACHED_PO_MARK]?.trim() || undefined,
      });
    }
    const next = found.nextPageToken ?? "";
    if (!next || next === pageToken) break;
    pageToken = next;
  }
  return out;
}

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

const GOOGLE_SHEET_MIME = "application/vnd.google-apps.spreadsheet";
const XLSX_EXPORT_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** ดาวน์โหลดชีต Google เป็น .xlsx ผ่าน Drive export (ต้องมีสิทธิ์ drive.file ต่อไฟล์นั้น) */
export async function exportSpreadsheetAsXlsx(
  token: string,
  spreadsheetId: string,
): Promise<{ bytes: Uint8Array; name: string }> {
  const meta = await driveJson<{ name?: string; mimeType?: string }>(
    token,
    `${DRIVE}/${encodeURIComponent(spreadsheetId)}?fields=name,mimeType`,
  );
  if (meta.mimeType !== GOOGLE_SHEET_MIME) throw new DriveError(404);
  const response = await driveResponse(
    token,
    `${DRIVE}/${encodeURIComponent(spreadsheetId)}/export?mimeType=${encodeURIComponent(XLSX_EXPORT_MIME)}`,
    { method: "GET" },
    GOOGLE_MEDIA_TIMEOUT_MS,
  );
  const bytes = await readBytesLimited(response, DRIVE_DOWNLOAD_BYTES_MAX);
  const raw = sanitizeDriveName(meta.name?.trim() || "ชีต", 200);
  const name = /\.xlsx$/i.test(raw) ? raw : `${raw}.xlsx`;
  return { bytes, name };
}

export async function downloadDriveFile(
  token: string,
  fileId: string,
): Promise<{ bytes: Uint8Array; mimeType: string; name: string }> {
  const meta = await driveJson<{ name?: string; mimeType?: string }>(
    token,
    `${DRIVE}/${encodeURIComponent(fileId)}?fields=name,mimeType`,
  );
  const response = await driveResponse(
    token,
    `${DRIVE}/${encodeURIComponent(fileId)}?alt=media`,
    { method: "GET" },
    GOOGLE_MEDIA_TIMEOUT_MS,
  );
  const bytes = await readBytesLimited(response, DRIVE_DOWNLOAD_BYTES_MAX);
  return {
    bytes,
    mimeType: meta.mimeType || response.headers.get("content-type") || "application/octet-stream",
    name: meta.name?.trim() || "document.pdf",
  };
}

export async function stampDriveFileAppProperties(
  token: string,
  fileId: string,
  appProperties: Record<string, string>,
): Promise<void> {
  await driveJson(token, `${DRIVE}/${encodeURIComponent(fileId)}`, {
    method: "PATCH",
    body: JSON.stringify({ appProperties }),
  });
}

export async function moveDriveFileToFolder(
  token: string,
  fileId: string,
  parentFolderId: string,
  options?: { name?: string; attachedPoNumber?: string },
): Promise<{ id: string; url: string; snapshot: { parents: string[]; name: string; appProperties: Record<string, string> } }> {
  const parent = parseDriveId(parentFolderId);
  if (!parent) throw new DriveError(400);
  const meta = await driveJson<{ parents?: string[]; name?: string; appProperties?: Record<string, string>; webViewLink?: string }>(
    token,
    `${DRIVE}/${encodeURIComponent(fileId)}?fields=parents,name,appProperties,webViewLink`,
  );
  const removeParents = (meta.parents ?? []).filter(Boolean).join(",");
  const params = new URLSearchParams({ addParents: parent });
  if (removeParents) params.set("removeParents", removeParents);
  const body: { name?: string } = {};
  if (options?.name) body.name = sanitizeDriveName(options.name, 200);
  await driveJson(token, `${DRIVE}/${encodeURIComponent(fileId)}?${params.toString()}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  const props: Record<string, string> = { lnwcost: FOLDER_MARK };
  const po = options?.attachedPoNumber?.trim();
  if (po) props[DRIVE_ATTACHED_PO_MARK] = po;
  await stampDriveFileAppProperties(token, fileId, props);
  const link = meta.webViewLink ?? `https://drive.google.com/file/d/${fileId}/view`;
  return { id: fileId, url: link, snapshot: { parents: meta.parents ?? [], name: meta.name ?? "", appProperties: meta.appProperties ?? {} } };
}

export async function restoreDriveFileSnapshot(token: string, fileId: string, snapshot: { parents: string[]; name: string; appProperties: Record<string, string> }): Promise<void> {
  const parents = snapshot.parents.map(parseDriveId);
  if (!parents.length || parents.some((id) => !id)) throw new DriveError(400);
  const current = await driveJson<{ parents?: string[] }>(token, `${DRIVE}/${encodeURIComponent(fileId)}?fields=parents`);
  const params = new URLSearchParams({ addParents: parents.join(",") });
  const removeParents = (current.parents ?? []).filter(Boolean).join(",");
  if (removeParents) params.set("removeParents", removeParents);
  await driveJson(token, `${DRIVE}/${encodeURIComponent(fileId)}?${params}`, {
    method: "PATCH",
    body: JSON.stringify({ name: snapshot.name, appProperties: snapshot.appProperties }),
  });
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
