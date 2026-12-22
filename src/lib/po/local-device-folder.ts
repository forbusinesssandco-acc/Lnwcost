import { execFile } from "node:child_process";
import { existsSync, statSync, writeFileSync } from "node:fs";
import { basename, isAbsolute, join, resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const PICK_FOLDER_SCRIPT = join(process.cwd(), "scripts", "pick-windows-folder.ps1");

export function isSafeIssuedPdfFileName(fileName: string): boolean {
  const name = fileName.trim();
  return Boolean(name) && name === basename(name) && /\.pdf$/i.test(name) && !name.includes("..");
}

export function isSafeIssuedPngFileName(fileName: string): boolean {
  const name = fileName.trim();
  return Boolean(name) && name === basename(name) && /\.png$/i.test(name) && !name.includes("..");
}

export function isSafeIssuedDeviceFileName(fileName: string): boolean {
  return isSafeIssuedPdfFileName(fileName) || isSafeIssuedPngFileName(fileName);
}

export function resolvedLocalFolder(folder: string): string | null {
  const trimmed = folder.trim();
  if (!trimmed || trimmed.includes("\0") || !isAbsolute(trimmed)) return null;
  const resolved = resolve(trimmed);
  try {
    if (!existsSync(resolved) || !statSync(resolved).isDirectory()) return null;
  } catch {
    return null;
  }
  return resolved;
}

export type WindowsFolderPickOutcome =
  | { status: "picked"; path: string }
  | { status: "cancelled" }
  | { status: "invalid_path" };

export async function pickWindowsFolderOutcome(): Promise<WindowsFolderPickOutcome> {
  if (process.platform !== "win32") return { status: "cancelled" };
  const { stdout } = await execFileAsync(
    "powershell.exe",
    ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", PICK_FOLDER_SCRIPT],
    { encoding: "utf8", windowsHide: false, timeout: 0, maxBuffer: 1024 * 1024 },
  );
  const raw = stdout.replace(/^\uFEFF/, "").trim();
  if (!raw) return { status: "cancelled" };
  const path = resolvedLocalFolder(raw);
  return path ? { status: "picked", path } : { status: "invalid_path" };
}

export async function pickWindowsFolder(): Promise<string | null> {
  const outcome = await pickWindowsFolderOutcome();
  return outcome.status === "picked" ? outcome.path : null;
}

export function writePdfToLocalFolder(folder: string, fileName: string, bytes: Uint8Array): string {
  const dir = resolvedLocalFolder(folder);
  if (!dir) throw new Error("โฟลเดอร์ไม่ถูกต้อง");
  if (!isSafeIssuedDeviceFileName(fileName)) throw new Error("ชื่อไฟล์ไม่ถูกต้อง");
  const target = resolve(dir, fileName);
  writeFileSync(target, bytes);
  return target;
}
