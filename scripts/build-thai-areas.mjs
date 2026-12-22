/**
 * Rebuild src/data/thai-areas.json from official sources only:
 * - กปป. ทำเนียบท้องที่ (ccaatt.xlsx)
 * - ไปรษณีย์ไทย รหัสไปรษณีย์ต่อรหัสตำบล กปป.
 *
 *   npm run build:thai-areas          # ใช้แคชถ้ายังใหม่ (ไม่ติดค่า API)
 *   npm run build:thai-areas:refresh  # บังคับดึงเน็ต + ลอง PDF เติมช่องว่าง
 *
 * ใน CI ไม่ดึงเน็ต — ใช้ check:thai-areas แทน
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as XLSX from "xlsx";
import { loadCachedBytes } from "./lib/thai-areas-cache.mjs";
import { extractPdfPlainText, postalMapFromPdfText } from "./lib/thailandpost-pdf-postal.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const outJson = path.join(root, "src/data/thai-areas.json");
const outMeta = path.join(root, "src/data/thai-areas.meta.json");
const postalSnapshotPath = path.join(
  root,
  "scripts/data/official/thailandpost-postal-by-dopa-code.json",
);

const DOPA_XLSX_URL = process.env.DOPA_CCAATT_URL ?? "https://stat.bora.dopa.go.th/dload/ccaatt.xlsx";
const THP_SUBDISTRICT_URL =
  process.env.THP_GET_SUBDISTRICT_URL ??
  "https://trackweb.thailandpost.co.th/post/api/web/getSubdistrict";
const THP_POSTCODE_PDF_URL =
  process.env.THP_POSTCODE_PDF_URL ??
  "https://file.thailandpost.com/upload/content/2558_56a9d444d5276.pdf";

if (process.argv.includes("--refresh")) process.env.THAI_AREAS_REFRESH = "1";

if (process.env.CI === "true" && process.env.THAI_AREAS_REFRESH !== "1") {
  await import("./check-thai-areas.mjs");
  process.exit(0);
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function normalizeDistrictName(province, district) {
  if (province === "กรุงเทพมหานคร") return district.replace(/^เขต\s*/u, "");
  return district.replace(/^อำเภอ\s*/u, "");
}

function normalizeSubdistrictName(province, subdistrict) {
  if (province === "กรุงเทพมหานคร") return subdistrict.replace(/^แขวง\s*/u, "");
  return subdistrict.replace(/^ตำบล\s*/u, "");
}

function dopaAreaLevel(code) {
  if (code % 1_000_000 === 0) return "province";
  if (code % 10_000 === 0) return "district";
  if (code % 100 === 0) return "subdistrict";
  return null;
}

function parseDopaCcaatt(xlsxBytes) {
  const wb = XLSX.read(xlsxBytes, { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const grid = XLSX.utils.sheet_to_json(sheet, { header: 1 });
  if (!grid.slice(0, 8).some(row => row[2]?.includes("ภาษาอังกฤษ"))) {
    throw new Error("Expected DOPA English names in column C");
  }
  let asOf = "";
  for (const row of grid.slice(0, 8)) {
    const text = String(row?.[0] ?? "");
    if (text.includes("ข้อมูล ณ วันที่")) asOf = text.replace(/^.*วันที่\s*/u, "").trim();
  }

  const provinces = new Map();
  const districts = new Map();
  const subdistricts = [];

  for (let i = 0; i < grid.length; i += 1) {
    const row = grid[i];
    const rawCode = row?.[0];
    if (typeof rawCode !== "number") continue;
    const nameTh = String(row?.[1] ?? "").trim();
    if (!nameTh || nameTh.startsWith("*")) continue;
    const abolished = row?.[3];
    if (typeof abolished === "number" && abolished > 0) continue;
    if (typeof abolished === "string" && abolished.trim() && abolished !== "0") continue;

    const level = dopaAreaLevel(rawCode);
    const dopaCode = String(Math.floor(rawCode / (level === "province" ? 1_000_000 : level === "district" ? 10_000 : 100)));
    const nameEn = String(row[2] ?? "").trim();
    if (level === "province") provinces.set(dopaCode, { nameTh, nameEn });
    else if (level === "district") districts.set(dopaCode, { nameTh, nameEn });
    else if (level === "subdistrict") {
      const districtCode = dopaCode.slice(0, 4);
      const provinceCode = dopaCode.slice(0, 2);
      const province = provinces.get(provinceCode);
      const districtRaw = districts.get(districtCode);
      if (!province || !districtRaw) continue;
      subdistricts.push({
        code: dopaCode,
        subdistrict: normalizeSubdistrictName(province.nameTh, nameTh),
        district: normalizeDistrictName(province.nameTh, districtRaw.nameTh),
        province: province.nameTh,
        subdistrictEn: nameEn,
        districtEn: districtRaw.nameEn,
        provinceEn: province.nameEn,
      });
    }
  }
  return { asOf, subdistricts };
}

function mapFromThpRows(rows) {
  const map = {};
  for (const row of rows) {
    const code =
      row.subdistrictsCode ??
      row.subdistrictCode ??
      (row.subdistrictsId ? String(row.subdistrictsId).replace(/^0x/, "") : "");
    const zip = String(row.zipcode ?? row.zipCode ?? row.postalCode ?? "").replace(/\D/g, "");
    if (!code || zip.length !== 5) continue;
    const key = String(code).replace(/\D/g, "").padStart(6, "0").slice(-6);
    if (!map[key]) map[key] = [];
    if (!map[key].includes(zip)) map[key].push(zip);
  }
  return map;
}

async function tryLiveThailandPostMap() {
  try {
    const res = await fetch(THP_SUBDISTRICT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    if (!res.ok) return null;
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length < 1000) return null;
    const map = mapFromThpRows(rows);
    return Object.keys(map).length > 1000 ? map : null;
  } catch {
    return null;
  }
}

function loadPostalSnapshot() {
  const snapshot = JSON.parse(readFileSync(postalSnapshotPath, "utf8"));
  return {
    map: snapshot.data ?? {},
    snapshotNote: snapshot.note,
  };
}

function mergePostalMaps(base, extra) {
  const map = { ...base };
  for (const [code, postals] of Object.entries(extra)) {
    if (!postals?.length) continue;
    if (!map[code]?.length) map[code] = postals;
  }
  return map;
}

async function loadThailandPostPostalByDopaCode(dopaSubdistricts) {
  const live = await tryLiveThailandPostMap();
  if (live) {
    return { map: live, source: "live", url: THP_SUBDISTRICT_URL, pdfUsed: false };
  }

  const snapshot = loadPostalSnapshot();
  let map = { ...snapshot.map };
  let pdfUsed = false;
  let pdfSha256;

  const missing = dopaSubdistricts.filter((s) => !(map[s.code]?.length > 0));
  const shouldTryPdf =
    process.env.THAI_AREAS_REFRESH === "1" ||
    process.env.THAI_AREAS_USE_PDF === "1" ||
    missing.length > 0;

  if (shouldTryPdf) {
    const pdfBytes = await loadCachedBytes(root, "thailandpost-postcode-2558.pdf", THP_POSTCODE_PDF_URL);
    pdfSha256 = sha256(pdfBytes);
    const pdfCompact = await extractPdfPlainText(new Uint8Array(pdfBytes));
    const fromPdf = postalMapFromPdfText(pdfCompact, missing.length > 0 ? missing : dopaSubdistricts);
    const before = Object.keys(map).filter((k) => map[k]?.length).length;
    map = mergePostalMaps(map, fromPdf);
    const after = Object.keys(map).filter((k) => map[k]?.length).length;
    pdfUsed = after > before;
  }

  return {
    map,
    source: pdfUsed ? "snapshot+pdf" : "snapshot",
    url: THP_SUBDISTRICT_URL,
    snapshotNote: snapshot.snapshotNote,
    pdfUsed,
    pdfSha256,
    referencePdf: THP_POSTCODE_PDF_URL,
  };
}

const dopaBytes = await loadCachedBytes(root, "dopa-ccaatt.xlsx", DOPA_XLSX_URL);
const dopa = parseDopaCcaatt(dopaBytes);
const postal = await loadThailandPostPostalByDopaCode(dopa.subdistricts);

const rows = [];
let withPostal = 0;
for (const sub of dopa.subdistricts) {
  const postals = postal.map[sub.code] ?? [];
  if (postals.length > 0) withPostal += 1;
  for (const postalRaw of postals.length ? postals : [0]) {
    const code = Number(String(postalRaw).replace(/\D/g, ""));
    rows.push([sub.subdistrict, sub.district, sub.province, Number.isFinite(code) ? code : 0,
      sub.code, sub.subdistrictEn, sub.districtEn, sub.provinceEn]);
  }
}

rows.sort(
  (a, b) =>
    a[2].localeCompare(b[2], "th") ||
    a[1].localeCompare(b[1], "th") ||
    a[0].localeCompare(b[0], "th") ||
    a[3] - b[3],
);

writeFileSync(outJson, JSON.stringify(rows));
writeFileSync(
  outMeta,
  `${JSON.stringify(
    {
      sources: [
        {
          id: "dopa_ccaatt",
          columns: { A: "DOPA code", B: "Thai names", C: "English names" },
          publisher: "กรมการปกครอง — ทำเนียบท้องที่",
          url: DOPA_XLSX_URL,
          sha256: sha256(dopaBytes),
          asOf: dopa.asOf || undefined,
          cacheDays: Number(process.env.THAI_AREAS_CACHE_DAYS ?? 30),
        },
        {
          id: "thailandpost_postal",
          publisher: "บริษัท ไปรษณีย์ไทย จำกัด",
          url: postal.url,
          referencePdf: postal.referencePdf,
          pdfUsed: postal.pdfUsed,
          pdfSha256: postal.pdfSha256,
          mode: postal.source,
          snapshotPath:
            postal.source !== "live" ? "scripts/data/official/thailandpost-postal-by-dopa-code.json" : undefined,
          snapshotNote: postal.snapshotNote,
        },
      ],
      fields: ["subdistrict", "district", "province", "postalCode", "dopaCode", "subdistrictEn", "districtEn", "provinceEn"],
      rowCount: rows.length,
      subdistrictsWithEnglish: dopa.subdistricts.filter(s => s.subdistrictEn && s.districtEn && s.provinceEn).length,
      activeSubdistricts: dopa.subdistricts.length,
      subdistrictsWithPostal: withPostal,
      builtAt: new Date().toISOString(),
    },
    null,
    2,
  )}\n`,
);

console.log(
  `Wrote ${rows.length} rows (${withPostal}/${dopa.subdistricts.length} subs with postal, ${postal.source}) → ${outJson}`,
);