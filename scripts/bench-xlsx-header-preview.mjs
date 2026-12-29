/**
 * วัดอ่านหัวคอลัมน์ xlsx — แบบเดิม (ทั้งชีต) vs แบบใหม่ (6 แถว) + ไล่ client
 * Usage: node scripts/bench-xlsx-header-preview.mjs <path.xlsx> [path2 ...]
 */
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import * as XLSX from "xlsx";

const PREVIEW_ROWS = 6;

function fullSheetHeaderPages(bytes) {
  const book = XLSX.read(bytes, { type: "array" });
  return book.SheetNames.map((name) => {
    const sheet = book.Sheets[name];
    if (!sheet) return { name, headers: [], rowCount: 0 };
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false });
    return { name, headers: (rows[0] ?? []).map(String), rowCount: rows.length };
  });
}

function previewHeaderPages(bytes) {
  const book = XLSX.read(bytes, { type: "array", sheetRows: PREVIEW_ROWS });
  return book.SheetNames.map((name) => {
    const sheet = book.Sheets[name];
    if (!sheet) return { name, headers: [], sampleRows: 0 };
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false });
    return { name, headers: (rows[0] ?? []).map(String), sampleRows: Math.max(0, rows.length - 1) };
  });
}

function median(nums) {
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function bench(label, fn, runs = 7) {
  fn();
  const times = [];
  for (let i = 0; i < runs; i += 1) {
    const t0 = performance.now();
    fn();
    times.push(performance.now() - t0);
  }
  return { label, msMedian: median(times), msMin: Math.min(...times), msMax: Math.max(...times) };
}

const paths = process.argv.slice(2);
if (paths.length === 0) {
  console.error("Usage: node scripts/bench-xlsx-header-preview.mjs <file.xlsx> ...");
  process.exit(1);
}

for (const path of paths) {
  const bytes = readFileSync(path);
  const sizeKb = (bytes.length / 1024).toFixed(1);
  console.log(`\n=== ${path} (${sizeKb} KiB) ===`);

  const fullOnce = fullSheetHeaderPages(bytes);
  for (const sheet of fullOnce) {
    console.log(`  แท็บ «${sheet.name}»: ${sheet.rowCount.toLocaleString()} แถว, ${sheet.headers.filter((h) => h.trim()).length} หัวคอลัมน์`);
  }

  const readDisk = performance.now();
  const fromDisk = new Uint8Array(bytes);
  const readMs = performance.now() - readDisk;

  const oldBench = bench("เดิม: อ่านทั้งชีต + หัวคอลัมน์", () => fullSheetHeaderPages(fromDisk));
  const newBench = bench("ใหม่: sheetRows=6 (หัว+ตัวอย่าง)", () => previewHeaderPages(fromDisk));
  const clientBench = bench("client: arrayBuffer+ใหม่ (จำลองในเบราว์เซอร์)", () => {
    const copy = new Uint8Array(fromDisk.buffer, fromDisk.byteOffset, fromDisk.byteLength);
    previewHeaderPages(copy);
  });

  console.log(`  โหลดไฟล์จากดิสก์: ${readMs.toFixed(1)} ms`);
  for (const row of [oldBench, newBench, clientBench]) {
    console.log(
      `  ${row.label}: กลาง ${row.msMedian.toFixed(1)} ms (ต่ำสุด ${row.msMin.toFixed(1)}, สูงสุด ${row.msMax.toFixed(1)})`,
    );
  }
  const speedup = oldBench.msMedian / Math.max(0.01, newBench.msMedian);
  console.log(`  เร็วกว่าเดิมประมาณ ${speedup.toFixed(1)}× (อ่านหัวคอลัมน์บนเครื่อง)`);
}