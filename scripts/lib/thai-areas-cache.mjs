import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

export function cacheDir(root) {
  const dir = path.join(root, "scripts/data/cache");
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function cacheMaxAgeMs() {
  const days = Number(process.env.THAI_AREAS_CACHE_DAYS ?? "30");
  return Number.isFinite(days) && days > 0 ? days * 86_400_000 : 30 * 86_400_000;
}

function sidecarPath(filePath) {
  return `${filePath}.meta.json`;
}

export function readCache(filePath) {
  if (!existsSync(filePath)) return null;
  const meta = existsSync(sidecarPath(filePath))
    ? JSON.parse(readFileSync(sidecarPath(filePath), "utf8"))
    : {};
  const age = Date.now() - (meta.fetchedAt ?? statSync(filePath).mtimeMs);
  if (age > cacheMaxAgeMs() && process.env.THAI_AREAS_REFRESH !== "1") {
    return null;
  }
  return { bytes: readFileSync(filePath), meta };
}

export async function loadCachedBytes(root, name, url) {
  const filePath = path.join(cacheDir(root), name);
  if (process.env.THAI_AREAS_REFRESH !== "1") {
    const hit = readCache(filePath);
    if (hit) return hit.bytes;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`fetch ${url}: ${res.status}`);
  const declared = Number(res.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > 5_000_000) throw new Error(`fetch ${url}: too large`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length > 5_000_000) throw new Error(`fetch ${url}: too large`);
  writeFileSync(filePath, bytes);
  writeFileSync(
    sidecarPath(filePath),
    `${JSON.stringify(
      {
        url,
        fetchedAt: Date.now(),
        sha256: createHash("sha256").update(bytes).digest("hex"),
      },
      null,
      2,
    )}\n`,
  );
  return bytes;
}