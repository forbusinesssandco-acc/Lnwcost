/**
 * Fail if git conflict markers remain in source (CI + local before push).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const marker = /^(<<<<<<<|=======|>>>>>>>)( |$)/m;
const skipDirs = new Set([
  ".git",
  "node_modules",
  ".next",
  "dist",
  "build",
  "coverage",
  ".agents",
  ".cursor",
]);
const extensions = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".jsx",
  ".json",
  ".css",
  ".md",
  ".yml",
  ".yaml",
]);

function walk(dir, hits) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (skipDirs.has(name)) continue;
    const st = statSync(full);
    if (st.isDirectory()) {
      walk(full, hits);
      continue;
    }
    const ext = path.extname(name);
    if (!extensions.has(ext)) continue;
    const text = readFileSync(full, "utf8");
    if (marker.test(text)) hits.push(path.relative(root, full));
  }
}

const hits = [];
walk(root, hits);
if (hits.length > 0) {
  console.error("check-merge-markers: พบเครื่องหมาย merge ที่ยังไม่แก้:");
  for (const file of hits) console.error(`  ${file}`);
  process.exit(1);
}
console.log("check-merge-markers: ok");