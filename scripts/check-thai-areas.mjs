/**
 * ตรวจไฟล์ที่อยู่ไทยใน repo — ไม่ดึงเน็ต (ใช้ใน CI)
 */
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const outJson = path.join(root, "src/data/thai-areas.json");
const outMeta = path.join(root, "src/data/thai-areas.meta.json");
const postalSnapshotPath = path.join(
  root,
  "scripts/data/official/thailandpost-postal-by-dopa-code.json",
);

function fail(msg) {
  console.error(`check-thai-areas: ${msg}`);
  process.exit(1);
}

if (!existsSync(outJson)) fail("ไม่พบ src/data/thai-areas.json — รัน npm run build:thai-areas บนเครื่อง dev");
if (!existsSync(outMeta)) fail("ไม่พบ src/data/thai-areas.meta.json");
if (!existsSync(postalSnapshotPath)) fail("ไม่พบ snapshot รหัสไปรษณีย์");

const rows = JSON.parse(readFileSync(outJson, "utf8"));
const meta = JSON.parse(readFileSync(outMeta, "utf8"));
const snapshot = JSON.parse(readFileSync(postalSnapshotPath, "utf8"));

if (!Array.isArray(rows) || rows.length < 7000) fail(`แถวน้อยเกินไป (${rows?.length ?? 0})`);
if (meta.rowCount !== rows.length) fail("rowCount ใน meta ไม่ตรง json");
if (!meta.activeSubdistricts || meta.activeSubdistricts < 7000) fail("activeSubdistricts ใน meta น่าสงสัย");
if (!snapshot.data || Object.keys(snapshot.data).length < 7000) fail("snapshot รหัสไปรษณีย์สั้นเกินไป");

const areas = new Map();
const postalCodes = new Set();
for (const row of rows) {
  if (!Array.isArray(row) || row.length !== 8 ||
      !row.every((value, i) => i === 3 ? Number.isInteger(value) && (value === 0 || /^[1-9]\d{4}$/.test(value))
        : typeof value === "string" && value.trim()) ||
      !/^\d{6}$/.test(row[4]) || !row.slice(5).every(name => /[a-z]/i.test(name))) {
    fail(`Invalid area: ${JSON.stringify(row)}`);
  }
  const code = row[4];
  const names = JSON.stringify([...row.slice(0, 3), ...row.slice(5)]);
  if (areas.has(code) && areas.get(code) !== names) fail(`Inconsistent names: ${code}`);
  areas.set(code, names);
  if (row[3]) postalCodes.add(code);
}
if (areas.size !== meta.activeSubdistricts || areas.size !== meta.subdistrictsWithEnglish ||
    postalCodes.size !== meta.subdistrictsWithPostal) fail("Area coverage mismatch");
if (!rows.some(row => row[4] === "100101" && row[5] === "Phra Borom Maha Ratchawang" &&
    row[6] === "Phra Nakhon" && row[7] === "Bangkok")) fail("DOPA English hierarchy mismatch");

console.log(`check-thai-areas: ok (${rows.length} rows, meta ${meta.builtAt})`);