/** วัด previewImportFiles บนเซิร์ฟเวอร์ (เดิม vs หลัง sheetRows) — ไม่รวมอัปโหลด HTTP */
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import * as XLSX from "xlsx";

async function previewImportFilesNew(bytes, name) {
  const { previewImportFiles } = await import("../src/lib/import/preview-source.ts");
  return previewImportFiles("xlsx", [{ bytes, name }], false);
}

function previewImportFilesOldFull(bytes, name) {
  const book = XLSX.read(bytes, { type: "array" });
  const merged = book.SheetNames.flatMap((sheetName) => {
    const sheet = book.Sheets[sheetName];
    if (!sheet) return [];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false });
    const headers = (rows[0] ?? []).map(String);
    if (!headers.some((h) => h.trim())) return [];
    return [{ id: sheetName, title: sheetName, headers }];
  });
  return { groups: merged.length, name };
}

const path = process.argv[2];
if (!path) {
  console.error("Usage: node scripts/bench-xlsx-preview-api.mjs <file.xlsx>");
  process.exit(1);
}
const bytes = new Uint8Array(readFileSync(path));
const name = path.split(/[/\\]/).pop() ?? "file.xlsx";

const warm = () => previewImportFilesOldFull(bytes, name);
warm();
const oldTimes = [];
for (let i = 0; i < 5; i += 1) {
  const t0 = performance.now();
  previewImportFilesOldFull(bytes, name);
  oldTimes.push(performance.now() - t0);
}

await previewImportFilesNew(bytes, name);
const newTimes = [];
let groupCount = 0;
for (let i = 0; i < 5; i += 1) {
  const t0 = performance.now();
  const out = await previewImportFilesNew(bytes, name);
  newTimes.push(performance.now() - t0);
  groupCount = out.groups.length;
}

const med = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
};

console.log(`ไฟล์: ${path} (${(bytes.length / 1024).toFixed(1)} KiB)`);
console.log(`กลุ่มหัวคอลัมน์ (โค้ดปัจจุบัน): ${groupCount}`);
console.log(`เดิม (parse ทั้งชีต แบบ preview เก่า): กลาง ${med(oldTimes).toFixed(1)} ms`);
console.log(`ใหม่ (previewImportFiles ปัจจุบัน): กลาง ${med(newTimes).toFixed(1)} ms`);
console.log(`ในแอป xlsx ไม่เรียก API preview แล้ว — ประมาณเวลา «ใหม่» + 0 ms อัปโหลด`);