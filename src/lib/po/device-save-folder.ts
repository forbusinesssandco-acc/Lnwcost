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
    if (trimmed) localStorage.setItem(PATH_KEY, trimmed);
    else localStorage.removeItem(PATH_KEY);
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
    const finish = (value: PickedDeviceFolder | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(value);
    };
    input.addEventListener("change", () => {
      finish(deviceFolderFromPickedFiles([...(input.files ?? [])] as ElectronFile[]));
    });
    input.addEventListener("cancel", () => finish(null));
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

/** พาธเต็มสำหรับแสดงในหน้าต่างยืนยัน */
export function deviceSaveFolderDisplay(savedPath: string, folderName: string, machinePath = ""): string {
  const path = savedPath.trim();
  if (path) return path;
  return deviceSaveFolderCaption(folderName, machinePath);
}

export async function loadDeviceSaveFolder(): Promise<FileSystemDirectoryHandle | null> {
  try {
    return await idbGet();
  } catch {
    return null;
  }
}

async function pickLocalMachineFolder(): Promise<PickedDeviceFolder | null> {
  const response = await fetch("/api/device/pick-folder", { method: "POST" });
  if (!response.ok) return pickDirectoryWithFileInput();
  const data = (await response.json()) as { path?: string | null };
  const path = data.path?.trim() ?? "";
  if (!path) return null;
  const name = path.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || path;
  await idbClear().catch(() => {});
  storeDeviceSaveFolderPath(path);
  return { name, handle: null, path };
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

export async function pickDeviceSaveFolder(): Promise<PickedDeviceFolder | null> {
  if (shouldUseLocalMachineFolderPicker()) {
    const picked = await pickLocalMachineFolder();
    if (picked) return picked;
    if (usesEmbeddedDirectoryInput()) return pickDirectoryWithFileInput();
    return null;
  }
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
  if (!picker) return pickDirectoryWithFileInput();
  try {
    const handle = await picker({ mode: "readwrite" });
    await idbSet(handle);
    const path = await resolveFolderDisplayPath(handle.name);
    storeDeviceSaveFolderPath(path);
    return { name: handle.name, handle, path };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return null;
    if (error instanceof DOMException && error.name === "NotAllowedError") {
      return pickDirectoryWithFileInput();
    }
    throw error;
  }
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
