/**
 * Guardrails for Google sheet *read* paths — keeps hot UI off duplicate API storms.
 * Playbook: docs/agents/sheet-read-performance.md
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src");
const skipDirs = new Set(["node_modules", ".next"]);
const extensions = new Set([".ts", ".tsx"]);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (skipDirs.has(name)) continue;
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (extensions.has(path.extname(name))) out.push(full);
  }
  return out;
}

const files = walk(src);
const problems = [];

for (const file of files) {
  const rel = path.relative(root, file).replaceAll("\\", "/");
  const text = readFileSync(file, "utf8");
  if (rel !== "src/lib/linked-sheets.ts" && /fetch\([^)]*\/api\/sheets\/files/.test(text)) {
    problems.push(`${rel}: ใช้ fetchSpreadsheetFiles จาก linked-sheets.ts แทน /api/sheets/files`);
  }
  if (
    rel !== "src/lib/sheets/schema-client.ts" &&
    rel !== "src/app/api/sheets/schema/route.ts" &&
    /fetch\([^)]*\/api\/sheets\/schema/.test(text)
  ) {
    problems.push(`${rel}: ใช้ fetchLinkedSheetSchemaIds จาก schema-client.ts แทน /api/sheets/schema`);
  }
  if (
    rel.startsWith("src/components/") &&
    /fetch\([^)]*\/api\/sheets\/goods-watch\?spreadsheetId=/.test(text) &&
    !text.includes("cachedClientFetch")
  ) {
    problems.push(`${rel}: รายการตามของควรผ่าน cachedClientFetch key sheet:<id>:goods-watch`);
  }
}

if (problems.length > 0) {
  console.error("check-sheet-read-seams failed:\n");
  for (const line of problems) console.error(`  - ${line}`);
  process.exit(1);
}

console.log("check-sheet-read-seams ok");