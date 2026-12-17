import {
  areasForPostalCode,
  isBangkokProvince,
  matchThaiArea,
  tryResolveThaiArea,
  type ThaiArea,
} from "@/lib/geo/thai-area";
import {
  districtLabel,
  formatThaiAreaSummary,
  legacyDistrictLabels,
  legacyProvinceLabels,
  legacySubdistrictLabels,
  provinceLabel,
  stripDistrictPrefix,
  stripProvincePrefix,
  stripSubdistrictPrefix,
  subdistrictLabel,
} from "@/lib/geo/thai-address-labels";

export type ThaiAddressParts = {
  houseNo: string;
  moo: string;
  street: string;
  subdistrict: string;
  district: string;
  province: string;
  postalCode: string;
};

export {
  formatThaiAreaSummary,
  stripDistrictPrefix,
  stripProvincePrefix,
  stripSubdistrictPrefix,
};

export const emptyThaiAddressParts = (): ThaiAddressParts => ({
  houseNo: "",
  moo: "",
  street: "",
  subdistrict: "",
  district: "",
  province: "",
  postalCode: "",
});

export function stripStreetPrefix(value: string): string {
  return value.trim().replace(/^(ถนน|ถ\.)\s*/u, "");
}

export function stripMooPrefix(value: string): string {
  return value.trim().replace(/^หมู่(?:ที่)?\s*/u, "");
}

function mooSegment(moo: string): string {
  const bare = stripMooPrefix(moo);
  return bare ? `หมู่ ${bare}` : "";
}

export function joinStreetParts(houseNo: string, moo: string, street: string): string {
  const roadRaw = street.trim();
  const road = roadRaw ? (/^(ถนน|ถ\.)/u.test(roadRaw) ? roadRaw : `ถนน${roadRaw}`) : "";
  return [houseNo.trim(), mooSegment(moo), road].filter(Boolean).join(" ");
}

export function splitStreetLine(
  streetLine: string,
): Pick<ThaiAddressParts, "houseNo" | "moo" | "street"> {
  const trimmed = streetLine.trim();
  if (!trimmed) return { houseNo: "", moo: "", street: "" };
  const road = trimmed.match(/(?:ถนน|ถ\.)\s*\S+(?:\s+\S+)*/u)?.[0]?.trim() ?? "";
  let rest = road ? trimmed.replace(road, " ").replace(/\s+/g, " ").trim() : trimmed;
  const mooMatch = rest.match(/หมู่(?:ที่)?\s*(\S+)/u);
  const moo = mooMatch ? stripMooPrefix(mooMatch[0]) : "";
  if (mooMatch) rest = rest.replace(mooMatch[0], " ").replace(/\s+/g, " ").trim();
  return { houseNo: rest, moo, street: stripStreetPrefix(road) };
}

function stripPostalSuffix(text: string): { body: string; postalCode: string } {
  const match = text.match(/^(.*?)(?:\s+(\d{5}))\s*$/u);
  if (!match) return { body: text.trim(), postalCode: "" };
  return { body: match[1]!.trim(), postalCode: match[2]! };
}

function stripAreaSegment(body: string, labels: string[]): string {
  let next = body;
  for (const label of labels) {
    if (!label) continue;
    next = next.replace(label, " ");
  }
  return next.replace(/\s+/g, " ").trim();
}

export function parseThaiAddressString(address: string): ThaiAddressParts {
  const trimmed = address.trim();
  if (!trimmed) return emptyThaiAddressParts();

  const { body, postalCode } = stripPostalSuffix(trimmed);
  const matched = matchThaiArea(trimmed) ?? matchThaiArea(body);

  if (matched) {
    let streetLine = stripAreaSegment(body, [
      ...legacySubdistrictLabels(matched.province, matched.subdistrict),
      ...legacyDistrictLabels(matched.province, matched.district),
      ...legacyProvinceLabels(matched.province),
    ]);
    if (!streetLine && !body.includes(matched.subdistrict)) streetLine = body;
    return {
      ...splitStreetLine(streetLine),
      subdistrict: matched.subdistrict,
      district: matched.district,
      province: matched.province,
      postalCode: postalCode || (matched.postalCode > 0 ? String(matched.postalCode) : ""),
    };
  }

  const bangkok = body.includes("กรุงเทพมหานคร");
  const subMatch = body.match(
    /(?:แขวง|ตำบล|ต\.)\s*([^\s]+(?:\s+[^\s]+)*?)(?=\s+(?:เขต|อำเภอ|อ\.)|\s+(?:จังหวัด|จ\.)|\s+กรุงเทพ|$)/u,
  );
  const distMatch = body.match(/(?:เขต|อำเภอ|อ\.)\s*([^\s]+(?:\s+[^\s]+)*?)(?=\s+(?:จังหวัด|จ\.)|\s+กรุงเทพ|$)/u);
  const provMatch = body.match(/(?:จังหวัด|จ\.)\s*([^\s]+(?:\s+[^\s]+)*?)$/u);
  const province = bangkok ? "กรุงเทพมหานคร" : (provMatch?.[1]?.trim() ?? "");
  let streetLine = body;
  for (const segment of [subMatch?.[0], distMatch?.[0], provMatch?.[0], bangkok ? "กรุงเทพมหานคร" : ""]) {
    if (segment) streetLine = streetLine.replace(segment, " ");
  }
  return {
    ...splitStreetLine(streetLine.replace(/\s+/g, " ").trim()),
    subdistrict: subMatch?.[1]?.trim() ?? "",
    district: distMatch?.[1]?.trim() ?? "",
    province,
    postalCode,
  };
}

export function composeThaiAddressString(parts: ThaiAddressParts): string {
  const sub = parts.subdistrict.trim() ? subdistrictLabel(parts.province, parts.subdistrict) : "";
  const dist = parts.district.trim() ? districtLabel(parts.province, parts.district) : "";
  const province = provinceLabel(parts.province);
  const postal = parts.postalCode.replace(/\D/g, "").slice(0, 5);
  return [joinStreetParts(parts.houseNo, parts.moo, parts.street), sub, dist, province, postal]
    .filter(Boolean)
    .join(" ");
}

const THAI_ADMIN_IN_ADDRESS =
  /(?:แขวง|เขต|ตำบล|อำเภอ|จังหวัด|ต\.|อ\.|จ\.|กรุงเทพ)/u;

/** แปลงที่อยู่ในชีตให้ตรงรูปแบบฟอร์ม + ชื่อตำบล/อำเภอจากตารางทำเนียบท้องที่ */
export function normalizeStoredThaiAddress(address: string): string {
  const trimmed = address.trim();
  if (!trimmed || !THAI_ADMIN_IN_ADDRESS.test(trimmed)) return trimmed;

  const parts = parseThaiAddressString(trimmed);
  if (!parts.subdistrict && !parts.district && !parts.province && !parts.postalCode) return trimmed;

  let resolved: ThaiAddressParts = {
    ...parts,
    subdistrict: stripSubdistrictPrefix(parts.subdistrict),
    district: stripDistrictPrefix(parts.district),
    province: isBangkokProvince(parts.province)
      ? "กรุงเทพมหานคร"
      : stripProvincePrefix(parts.province) || parts.province,
  };

  const postalRows = resolved.postalCode.length === 5 ? areasForPostalCode(resolved.postalCode) : [];
  const area =
    matchThaiArea(trimmed) ??
    tryResolveThaiArea(resolved.subdistrict, resolved.district, resolved.province) ??
    (resolved.subdistrict && resolved.postalCode.length === 5
      ? postalRows.find((row) => row.subdistrict === resolved.subdistrict)
      : undefined);

  if (area) resolved = applyThaiAreaToParts(resolved, area);

  const next = composeThaiAddressString(resolved);
  return next === trimmed ? trimmed : next;
}

export function applyThaiAreaToParts(parts: ThaiAddressParts, area: ThaiArea): ThaiAddressParts {
  return {
    ...parts,
    subdistrict: area.subdistrict,
    district: area.district,
    province: area.province,
    postalCode: area.postalCode > 0 ? String(area.postalCode) : parts.postalCode,
  };
}

export function resolvePartsFromSubdistrictInput(parts: ThaiAddressParts): ThaiAddressParts {
  const subdistrict = stripSubdistrictPrefix(parts.subdistrict);
  if (!subdistrict) {
    return { ...parts, subdistrict: "", district: "", province: "", postalCode: "" };
  }
  const area = tryResolveThaiArea(subdistrict, parts.district, parts.province);
  if (area) return applyThaiAreaToParts({ ...parts, subdistrict }, area);
  return { ...parts, subdistrict, district: "", province: "", postalCode: "" };
}

/** รหัสไปรษณีย์ไม่ครบหรือเปลี่ยน — ล้างข้อมูลตำบล/อำเภอ/จังหวัดที่เติมไว้ก่อนหน้า */
export function partsFromPostalDigits(parts: ThaiAddressParts, rawDigits: string): ThaiAddressParts {
  const digits = rawDigits.replace(/\D/g, "").slice(0, 5);
  const base = { ...parts, postalCode: digits };
  if (digits.length < 5) {
    return { ...base, subdistrict: "", district: "", province: "" };
  }
  const rows = areasForPostalCode(digits);
  if (rows.length === 0) {
    return { ...base, subdistrict: "", district: "", province: "" };
  }
  const district = rows[0]!.district;
  const province = rows[0]!.province;
  const keepSub = parts.subdistrict.trim()
    ? rows.find((row) => row.subdistrict === parts.subdistrict.trim())
    : undefined;
  const subdistrict =
    rows.length === 1 ? rows[0]!.subdistrict : keepSub ? keepSub.subdistrict : "";
  return { ...base, district, province, subdistrict };
}

/** พิมพ์ตำบลใหม่ — อำเภอ/จังหวัด/รหัสไปรษณีย์ตั้งเมื่อผู้ใช้เลือกจากรายการเท่านั้น */
export function partsFromSubdistrictTyping(parts: ThaiAddressParts, rawSubdistrict: string): ThaiAddressParts {
  const subdistrict = stripSubdistrictPrefix(rawSubdistrict);
  if (!subdistrict) {
    return { ...parts, subdistrict: "", district: "", province: "", postalCode: "" };
  }
  return { ...parts, subdistrict, district: "", province: "", postalCode: "" };
}