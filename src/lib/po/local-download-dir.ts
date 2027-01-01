import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";

const DOWNLOADS_SHELL_FOLDER = "{374DE290-123F-4565-9164-39C4925E467B}";

export function parseRegExpandValue(output: string): string {
  const line = output.split(/\r?\n/).find((row) => row.includes("REG_EXPAND_SZ") || row.includes("REG_SZ"));
  if (!line) return "";
  const match = line.match(/REG_(?:EXPAND_)?SZ\s+(.+)$/);
  return match?.[1]?.trim() ?? "";
}

export function expandEnvPath(
  value: string,
  env: Record<string, string | undefined> = process.env,
): string {
  return value.replace(/%([^%]+)%/gi, (_, key: string) => env[key] ?? env[key.toUpperCase()] ?? "");
}

function readJson(file: string): Record<string, unknown> | null {
  try {
    if (!existsSync(file)) return null;
    return JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function chromiumUserDataDir(userAgent: string): string | null {
  const local = process.env.LOCALAPPDATA?.trim();
  if (!local) return null;
  if (/Edg\//i.test(userAgent)) return join(local, "Microsoft", "Edge", "User Data");
  return join(local, "Google", "Chrome", "User Data");
}

function readChromiumDownloadDir(userAgent: string): string {
  const root = chromiumUserDataDir(userAgent);
  if (!root) return "";
  const state = readJson(join(root, "Local State"));
  const profile =
    state && typeof state.profile === "object" && state.profile && "last_used" in state.profile
      ? String((state.profile as { last_used?: string }).last_used || "Default")
      : "Default";
  const prefs = readJson(join(root, profile, "Preferences"));
  const download = prefs?.download;
  if (!download || typeof download !== "object") return "";
  const dir = (download as { default_directory?: unknown }).default_directory;
  return typeof dir === "string" ? dir.trim() : "";
}

function windowsKnownDownloads(): string {
  try {
    const output = execFileSync(
      "reg",
      ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders", "/v", DOWNLOADS_SHELL_FOLDER],
      { encoding: "utf8" },
    );
    const expanded = expandEnvPath(parseRegExpandValue(output)).trim();
    if (expanded) return expanded;
  } catch {
    /* fall through */
  }
  return join(homedir(), "Downloads");
}

/** พาธโฟลเดอร์ดาวน์โหลดของเครื่องที่รันเซิร์ฟเวอร์ — ใช้ได้เมื่อแอปเปิดบนเครื่องผู้ใช้ */
export function localBrowserDownloadDir(userAgent: string): string | null {
  if (process.platform === "win32") {
    const fromBrowser = readChromiumDownloadDir(userAgent);
    if (fromBrowser) return fromBrowser;
    const known = windowsKnownDownloads();
    return known || null;
  }
  const downloads = join(homedir(), "Downloads");
  return existsSync(downloads) ? downloads : null;
}

const SKIP_DIR_NAMES = new Set([
  "AppData",
  "Application Data",
  "node_modules",
  ".git",
  "Windows",
  "Program Files",
  "Program Files (x86)",
  "ProgramData",
  "$Recycle.Bin",
  "Recovery",
]);

/** หาพาธเต็มของโฟลเดอร์จากชื่อ — ใช้แสดงผลเมื่อเบราว์เซอร์ส่งมาแค่ชื่อโฟลเดอร์ */
export function findLocalFolderByName(
  folderName: string,
  roots: string[] = defaultFolderSearchRoots(),
  maxDepth = 5,
): string | null {
  const want = folderName.trim();
  if (!want || want.includes("..") || /[\\/]/.test(want)) return null;
  const hits: { path: string; mtime: number }[] = [];
  const seen = new Set<string>();

  const consider = (full: string) => {
    const key = full.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    try {
      hits.push({ path: full, mtime: statSync(full).mtimeMs });
    } catch {
      /* skip unreadable */
    }
  };

  const walk = (dir: string, depth: number, depthLimit: number) => {
    if (depth > depthLimit) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || SKIP_DIR_NAMES.has(entry.name)) continue;
      const full = join(dir, entry.name);
      if (entry.name === want) consider(full);
      walk(full, depth + 1, depthLimit);
    }
  };

  for (const root of roots) {
    if (!root || !existsSync(root)) continue;
    const beside = join(dirname(root), want);
    if (existsSync(beside)) consider(beside);
    if (basename(root) === want) consider(root);
    const depthLimit = /^[A-Za-z]:\\$/.test(root) ? 3 : maxDepth;
    walk(root, 1, depthLimit);
  }
  if (hits.length === 0) return null;
  hits.sort((a, b) => b.mtime - a.mtime);
  return hits[0]?.path ?? null;
}

export function defaultFolderSearchRoots(): string[] {
  const home = homedir();
  const users = dirname(home);
  const roots = [home, join(home, "OneDrive"), join(home, "OneDrive", "Documents"), join(users, "Public")];
  if (process.platform === "win32") {
    for (const letter of "CDEFGHIJKLMNOPQRSTUVWXYZ") {
      const drive = `${letter}:\\`;
      if (existsSync(drive)) roots.push(drive);
    }
  }
  return roots;
}

export function deviceLocalAllowed(request: Request): boolean {
  if (process.env.VERCEL) return false;
  const urlHost = new URL(request.url).hostname;
  const headerHost = (request.headers.get("host") ?? "").replace(/:\d+$/, "");
  return isLoopbackHost(urlHost) && isLoopbackHost(headerHost);
}

export function isLoopbackHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
}
