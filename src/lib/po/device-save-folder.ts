const DB_NAME = "lnwcost-device-save";
const STORE = "handles";
const KEY = "issued-pdf-dir";
const PATH_KEY = "lnwcost-device-save-path";

export type PickedDeviceFolder = {
  name: string;
  handle: FileSystemDirectoryHandle | null;
  path: string;
};

type ElectronFile = File & { path?: string };

type DirectoryPickerWindow = Window & {
  showDirectoryPicker?: (options?: { mode?: "read" | "readwrite" }) => Promise<FileSystemDirectoryHandle>;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function idbGet(): Promise<FileSystemDirectoryHandle | null> {
  if (typeof indexedDB === "undefined") return null;
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

async function idbClear(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

async function idbSet(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(handle, KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export function canPickDeviceSaveFolder(): boolean {
  return typeof window !== "undefined";
}

/** Grok Build / Electron เปิดหน้าต่างไฟล์ได้ แต่ showDirectoryPicker ไม่ขึ้นหน้าต่าง */
export function usesEmbeddedDirectoryInput(): boolean {
  return typeof navigator !== "undefined" && /\bElectron\//i.test(navigator.userAgent);
}

/** แอปรันบนเครื่องผู้ใช้ (localhost) — เลือกโฟลเดอร์ผ่านเซิร์ฟเวอร์เพื่อได้พาธเต็ม */
export function isLocalDevHost(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname.trim().toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
}

function shouldUseLocalMachineFolderPicker(): boolean {
  return usesEmbeddedDirectoryInput();
}

export function loadDeviceSaveFolderPath(): string {
  try {
    return localStorage.getItem(PATH_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function storeDeviceSaveFolderPath(path: string): void {
  try {
    const trimmed = path.trim();
    if (!trimmed) return;
    localStorage.setItem(PATH_KEY, trimmed);
  } catch {
    /* ignore quota / private mode */
  }
}

function parentDir(filePath: string): string {
  return filePath.replace(/[\\/][^\\/]+$/, "");
}

/** ชื่อโฟลเดอร์และพาธเต็มจากไฟล์ใน webkitdirectory (Electron มี File.path) */
export function deviceFolderFromPickedFiles(
  files: Array<{ name: string; webkitRelativePath: string; path?: string }>,
): PickedDeviceFolder | null {
  const file = files[0];
  if (!file) return null;
  const relative = (file.webkitRelativePath || file.name).replace(/\\/g, "/");
  const parts = relative.split("/").filter(Boolean);
  const name = parts[0] || file.name;
  let path = "";
  const full = file.path?.trim() ?? "";
  if (full && parts.length > 0) {
    path = full;
    for (let i = 0; i < parts.length - 1; i += 1) path = parentDir(path);
  }
  return { name, handle: null, path };
}

function pickDirectoryWithFileInput(): Promise<PickedDeviceFolder | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.setAttribute("webkitdirectory", "");
    input.setAttribute("directory", "");
    input.style.position = "fixed";
    input.style.left = "-9999px";
    let settled = false;
    let pickedOnChange = false;
    const finish = (value: PickedDeviceFolder | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(value);
    };
    input.addEventListener("change", () => {
      pickedOnChange = true;
      finish(deviceFolderFromPickedFiles([...(input.files ?? [])] as ElectronFile[]));
    });
    input.addEventListener("cancel", () => {
      window.setTimeout(() => {
        if (!pickedOnChange) finish(null);
      }, 0);
    });
    document.body.appendChild(input);
    input.click();
  });
}

/** ชื่อโฟลเดอร์ที่เลือก หรือพาธดาวน์โหลดของเครื่องเมื่อยังไม่ได้เลือก */
export function deviceSaveFolderCaption(folderName: string, machinePath = ""): string {
  const picked = folderName.trim();
  const path = machinePath.trim();
  if (picked) {
    const leaf = path.replace(/[\\/]+$/, "").split(/[\\/]/).pop() ?? "";
    return leaf === picked ? path : picked;
  }
  return path || "โฟลเดอร์ดาวน์โหลดของเบราว์เซอร์";
}

function isAbsoluteFolderPath(path: string): boolean {
  const trimmed = path.trim();
  return /^[A-Za-z]:[\\/]/.test(trimmed) || trimmed.startsWith("\\\\") || trimmed.startsWith("/");
}

/** พาธเต็มสำหรับแสดงในหน้าต่างยืนยัน — ไม่โชว์แค่ชื่อโฟลเดอร์ */
export function deviceSaveFolderDisplay(savedPath: string, folderName: string, machinePath = ""): string {
  const path = savedPath.trim();
  if (isAbsoluteFolderPath(path)) return path;
  const machine = machinePath.trim();
  const name = folderName.trim();
  const leaf = machine.replace(/[\\/]+$/, "").split(/[\\/]/).pop() ?? "";
  if (machine && (!name || leaf === name)) return machine;
  if (path) return path;
  return deviceSaveFolderCaption(name, machine);
}

/** พาธที่เขียนไฟล์จริง — ตรงกับที่โชว์ในหน้าต่างยืนยัน */
export function deviceWriteFolderPath(savedPath: string, downloadPath: string): string {
  return savedPath.trim() || downloadPath.trim();
}

export async function loadDeviceSaveFolder(): Promise<FileSystemDirectoryHandle | null> {
  try {
    return await idbGet();
  } catch {
    return null;
  }
}

async function withFullFolderPath(picked: PickedDeviceFolder): Promise<PickedDeviceFolder> {
  if (isAbsoluteFolderPath(picked.path)) return picked;
  const resolved = picked.name.trim() ? await resolveFolderDisplayPath(picked.name) : "";
  return resolved ? { ...picked, path: resolved } : picked;
}

type LocalMachineFolderPick =
  | { status: "picked"; folder: PickedDeviceFolder }
  | { status: "cancelled" }
  | { status: "invalid_path" }
  | { status: "fallback" }
  | { status: "skipped" };

export type DeviceFolderPickFailureReason = "cancelled" | "invalid_path" | "failed";

export type DeviceFolderPickResult =
  | { ok: true; folder: PickedDeviceFolder }
  | { ok: false; reason: DeviceFolderPickFailureReason };

async function pickLocalMachineFolder(): Promise<LocalMachineFolderPick> {
  if (!isLocalDevHost()) return { status: "skipped" };
  try {
    const response = await fetch("/api/device/pick-folder", { method: "POST" });
    const data = (await response.json()) as {
      path?: string | null;
      cancelled?: boolean;
      invalidPath?: boolean;
    };
    if (response.ok) {
      const path = data.path?.trim() ?? "";
      if (path) {
        const name = path.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || path;
        await idbClear().catch(() => {});
        return { status: "picked", folder: { name, handle: null, path } };
      }
      if (data.invalidPath) return { status: "invalid_path" };
      return { status: "cancelled" };
    }
    if (response.status === 422 && data.invalidPath) return { status: "invalid_path" };
  } catch {
    /* เครือข่ายหรือเซิร์ฟเวอร์ล้ม */
  }
  return { status: "fallback" };
}

export async function resolveFolderDisplayPath(folderName: string): Promise<string> {
  try {
    const response = await fetch(`/api/device/folder-path?name=${encodeURIComponent(folderName)}`);
    if (!response.ok) return "";
    const data = (await response.json()) as { path?: string | null };
    return data.path?.trim() ?? "";
  } catch {
    return "";
  }
}

async function finalizePickedFolder(picked: PickedDeviceFolder | null): Promise<PickedDeviceFolder | null> {
  if (!picked) return null;
  const full = await withFullFolderPath(picked);
  if (full.path) storeDeviceSaveFolderPath(full.path);
  return full;
}

async function pickBrowserDeviceFolder(): Promise<PickedDeviceFolder | null> {
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
  if (picker) {
    try {
      const handle = await picker({ mode: "readwrite" });
      await idbSet(handle);
      return { name: handle.name, handle, path: "" };
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return null;
      if (!(error instanceof DOMException && error.name === "NotAllowedError")) throw error;
    }
  }
  return pickDirectoryWithFileInput();
}

async function finalizePickResult(
  picked: PickedDeviceFolder | null,
  reasonOnNull: DeviceFolderPickFailureReason,
): Promise<DeviceFolderPickResult> {
  const folder = await finalizePickedFolder(picked);
  return folder ? { ok: true, folder } : { ok: false, reason: reasonOnNull };
}

async function pickFromBrowserOrFileInput(): Promise<DeviceFolderPickResult> {
  const picked = await finalizePickedFolder(await pickBrowserDeviceFolder());
  return picked ? { ok: true, folder: picked } : { ok: false, reason: "cancelled" };
}

async function pickFromFileInputOnly(): Promise<DeviceFolderPickResult> {
  return finalizePickResult(await pickDirectoryWithFileInput(), "cancelled");
}

export async function pickDeviceSaveFolder(): Promise<DeviceFolderPickResult> {
  const machine = await pickLocalMachineFolder();
  if (machine.status === "picked") {
    return finalizePickResult(machine.folder, "failed");
  }
  if (machine.status === "invalid_path") return { ok: false, reason: "invalid_path" };

  if (shouldUseLocalMachineFolderPicker()) {
    if (machine.status === "cancelled") {
      const filePick = await pickFromFileInputOnly();
      return filePick.ok ? filePick : { ok: false, reason: "cancelled" };
    }
    if (machine.status === "fallback") {
      return pickFromFileInputOnly();
    }
    return pickFromBrowserOrFileInput();
  }

  if (machine.status === "cancelled") return { ok: false, reason: "cancelled" };
  if (machine.status === "fallback" || machine.status === "skipped") {
    return pickFromBrowserOrFileInput();
  }
  return { ok: false, reason: "failed" };
}

export async function writePdfToLocalDevicePath(
  folder: string,
  fileName: string,
  bytes: Uint8Array,
): Promise<void> {
  const form = new FormData();
  form.set("folder", folder);
  form.set("fileName", fileName);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  form.set("file", new Blob([copy], { type: "application/pdf" }), fileName);
  const response = await fetch("/api/device/save-pdf", { method: "POST", body: form });
  if (!response.ok) throw new Error("บันทึก PDF ลงโฟลเดอร์ไม่ได้");
}

type WritableDirectoryHandle = FileSystemDirectoryHandle & {
  queryPermission: (desc: { mode: "readwrite" }) => Promise<PermissionState>;
  requestPermission: (desc: { mode: "readwrite" }) => Promise<PermissionState>;
};

export async function ensureDeviceSaveFolderWrite(handle: FileSystemDirectoryHandle): Promise<boolean> {
  const dir = handle as WritableDirectoryHandle;
  const current = await dir.queryPermission({ mode: "readwrite" });
  if (current === "granted") return true;
  return (await dir.requestPermission({ mode: "readwrite" })) === "granted";
}

export async function writePdfToDeviceFolder(
  handle: FileSystemDirectoryHandle,
  fileName: string,
  bytes: Uint8Array,
): Promise<void> {
  if (!(await ensureDeviceSaveFolderWrite(handle))) {
    throw new Error("ไม่มีสิทธิ์เขียนโฟลเดอร์");
  }
  const file = await handle.getFileHandle(fileName, { create: true });
  const writable = await file.createWritable();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  await writable.write(copy);
  await writable.close();
}
