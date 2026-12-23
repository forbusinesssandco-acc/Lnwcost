import areas from "@/data/thai-areas.json";
import { ADDRESS_HEADERS } from "@/constants/sheets";
import {
  joinStreetParts,
  normalizeStoredThaiAddress,
  parseThaiAddressString,
  splitSheetAddressLines,
} from "./thai-address-fields";
import { tryResolveThaiArea } from "./thai-area";
import { districtLabel, provinceLabel, subdistrictLabel } from "./thai-address-labels";

type AreaRow = [string, string, string, number, string, string, string, string];

function foldEnglish(value: string): string {
  return value
    .toLowerCase()
    .replace(/kh/g, "k")
    .replace(/ph/g, "p")
    .replace(/th/g, "t")
    .replace(/d/g, "t")
    .replace(/[^a-z]/g, "")
    .replace(/[aeiou]/g, "");
}

function columnsFromParts(
  line1: string,
  line2: string,
  subdistrict: string,
  district: string,
  province: string,
  postal: string,
  prefix: string,
): Record<string, string> {
  if (!subdistrict || !district || !province) return {};
  const values = [line1, line2, subdistrict, district, province, postal, "TH"];
  return Object.fromEntries(ADDRESS_HEADERS.map((key, i) => [prefix + key, values[i] ?? ""]));
}

function matchExactNames(body: string, postal: string, prefix: string, thai: boolean): Record<string, string> {
  const labels = thai
    ? ["(?:แขวง|ตำบล|ต\\.)?", "(?:เขต|อำเภอ|อ\\.)?", "(?:จังหวัด|จ\\.)?"]
    : ["(?:(?:Khwaeng|Tambon)\\s+)?", "(?:(?:Khet|Amphoe)\\s+)?", "(?:Changwat\\s+)?"];
  let result: Record<string, string> = {};
  for (const row of areas as AreaRow[]) {
    if (row[3] !== Number(postal)) continue;
    const names = thai ? row.slice(0, 3) : row.slice(5, 8);
    if (names.some((name) => !name)) continue;
    const suffix = names
      .map(
        (name, i) =>
          `${labels[i]}\\s*(${String(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll(" ", "\\s+")})`,
      )
      .join("[,\\s]+");
    const parts = body.match(new RegExp(`(?:^|[,\\s]+)${suffix}$`, "iu"));
    if (!parts) continue;
    if (Object.keys(result).length) return {};
    const raw = body.slice(0, parts.index).trim();
    const lines = raw.split(/\r?\n/);
    const split = splitSheetAddressLines(lines[0] ?? "");
    const line2 = [split.line2, lines.slice(1).join("\n").trim()].filter(Boolean).join("\n");
    result = columnsFromParts(split.line1, line2, parts[1] ?? "", parts[2] ?? "", parts[3] ?? "", postal, prefix);
  }
  return result;
}

function matchExact(body: string, postal: string, prefix: string): Record<string, string> {
  if (/[ก-๙]/u.test(body)) {
    const thai = matchExactNames(body, postal, prefix, true);
    if (Object.keys(thai).length) return thai;
  }
  return matchExactNames(body, postal, prefix, false);
}

function matchThaiFallback(raw: string, prefix: string): Record<string, string> {
  const parts = parseThaiAddressString(raw);
  const district =
    parts.district === "เมือง" && parts.province ? `เมือง${parts.province}` : parts.district;
  const area = tryResolveThaiArea(parts.subdistrict, district, parts.province);
  if (!area) return {};
  if (parts.postalCode && area.postalCode && String(area.postalCode) !== parts.postalCode) return {};
  const { line1, line2 } = splitSheetAddressLines(
    joinStreetParts(parts.houseNo, parts.moo, parts.street),
  );
  return columnsFromParts(
    line1,
    line2,
    area.subdistrict,
    area.district,
    area.province,
    parts.postalCode || (area.postalCode > 0 ? String(area.postalCode) : ""),
    prefix,
  );
}

function matchEnglishFallback(body: string, postal: string, prefix: string): Record<string, string> {
  const folded = foldEnglish(body);
  const hits = (areas as AreaRow[]).filter((row) => {
    if (row[3] !== Number(postal) || !row[5] || !row[6] || !row[7]) return false;
    return folded.includes(foldEnglish(row[5])) && folded.includes(foldEnglish(row[6])) && folded.includes(foldEnglish(row[7]));
  });
  const specific = hits.filter((row) => foldEnglish(row[5]) !== foldEnglish(row[6]));
  const hit = hits.length === 1 ? hits[0] : specific.length === 1 ? specific[0] : undefined;
  if (!hit) return {};
  const line = body
    .replace(new RegExp(hit[5]!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), " ")
    .replace(new RegExp(hit[6]!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), " ")
    .replace(new RegExp(hit[7]!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), " ")
    .replace(/\b(?:Khwaeng|Tambon|Khet|Amphoe|Changwat|Thailand)\b/gi, " ")
    .replace(/[,\s]+/g, " ")
    .trim();
  const leftover = body.includes("\n") ? body.split(/\r?\n/)[0]!.trim() : line || body.trim();
  const { line1, line2 } = splitSheetAddressLines(leftover);
  return columnsFromParts(line1, line2, hit[5]!, hit[6]!, hit[7]!, postal, prefix);
}

/** แยกที่อยู่ลงคอลัมน์ชีต — address_line1 เลขที่, address_line2 หมู่/ถนน/ชื่ออาคาร */
export function sheetAddressColumns(raw: string, prefix = ""): Record<string, string> {
  const canonical = normalizeStoredThaiAddress(raw);
  const parsed = addressColumns(canonical, prefix);
  if (Object.keys(parsed).length || !canonical.trim()) return parsed;
  const { line1, line2 } = splitSheetAddressLines(canonical.trim());
  return Object.fromEntries(
    ADDRESS_HEADERS.map((key) => [
      prefix + key,
      key === "address_line1" ? line1 : key === "address_line2" ? line2 : "",
    ]),
  );
}

export function addressColumns(raw: string, prefix = ""): Record<string, string> {
  const source = normalizeStoredThaiAddress(raw);
  const match = source.trim().match(/^([\s\S]+?)(?:[,\s]+(?:Thailand|ประเทศไทย))?[,\s]+(\d{5})(?:[,\s]+(?:Thailand|ประเทศไทย))?$/i);
  if (!match) return matchThaiFallback(source, prefix);
  const [, body, postal] = match;
  const exact = matchExact(body, postal, prefix);
  if (Object.keys(exact).length) return exact;
  if (/[ก-๙]/u.test(body)) {
    const thai = matchThaiFallback(source, prefix);
    if (Object.keys(thai).length) return thai;
  }
  return matchEnglishFallback(body, postal, prefix);
}

export function composeAddress(row: Record<string, string>, prefix = ""): string {
  const [first, second, subdistrict, district, province, postal] =
    ADDRESS_HEADERS.map(key => String(row[prefix + key] ?? "").trim());
  const area = /[ก-๙]/u.test(province)
    ? [subdistrict && subdistrictLabel(province, subdistrict), district && districtLabel(province, district),
        provinceLabel(province), postal].filter(Boolean).join(" ")
    : [
        subdistrict && `${/bangkok/i.test(province) ? "Khwaeng" : "Tambon"} ${subdistrict}`,
        district && `${/bangkok/i.test(province) ? "Khet" : "Amphoe"} ${district}`,
        province,
        postal,
      ].filter(Boolean).join(" ");
  const composed = [first, second, area].filter(Boolean).join(" ") || row[prefix + "address"] || row.address || "";
  return composed ? normalizeStoredThaiAddress(composed) : "";
}
