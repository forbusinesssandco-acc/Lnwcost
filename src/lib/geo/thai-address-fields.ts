import {
  areaUsesLatin,
  areasForPostalCode,
  englishAreaNames,
  isBangkokProvince,
  matchThaiArea,
  tryResolveThaiArea,
  tryResolveThaiAreaLoose,
  type ThaiArea,
} from "@/lib/geo/thai-area";
import {
  districtLabel,
  formatEnglishAreaSummary,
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
  formatEnglishAreaSummary,
  formatThaiAreaSummary,
  stripDistrictPrefix,
  stripProvincePrefix,
  stripSubdistrictPrefix,
};

export function partsUseEnglishArea(parts: Pick<ThaiAddressParts, "subdistrict" | "district" | "province">): boolean {
  return areaUsesLatin(`${parts.subdistrict} ${parts.district} ${parts.province}`);
}

function areaFieldNames(area: ThaiArea, english: boolean) {
  return english ? englishAreaNames(area) : area;
}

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
  const road = roadRaw
    ? /^(ถนน|ถ\.)/u.test(roadRaw)
      ? roadRaw
      : /[ก-๙]/u.test(roadRaw)
        ? `ถนน${roadRaw}`
        : roadRaw
    : "";
  return [houseNo.trim(), mooSegment(moo), road].filter(Boolean).join(" ");
}

export function splitStreetLine(
  streetLine: string,
): Pick<ThaiAddressParts, "houseNo" | "moo" | "street"> {
  const trimmed = streetLine.trim();
  if (!trimmed) return { houseNo: "", moo: "", street: "" };
  const road = trimmed.match(/(?:ถนน|ถ\.)\s*\S+(?:\s+\S+)*/u)?.[0]?.trim() ?? "";
  let rest = road ? trimmed.replace(road, " ").replace(/\s+/g, " ").trim() : trimmed;
  let mooMatch = rest.match(/หมู่(?:ที่)?\s*(\S+)/u);
  if (!mooMatch) mooMatch = rest.match(/ม\.\s*(\S+)/u);
  const moo = mooMatch
    ? mooMatch[0].startsWith("ม.")
      ? mooMatch[1]!
      : stripMooPrefix(mooMatch[0])
    : "";
  if (mooMatch) rest = rest.replace(mooMatch[0], " ").replace(/\s+/g, " ").trim();
  if (!road && !moo) {
    const houseLead = rest.match(/^(\d+(?:\/\d+)*(?:-\d+)?)(?:\s+(.+))?$/u);
    const afterHouse = houseLead?.[2]?.trim() ?? "";
    const streetStartsAdmin =
      /^(?:แขวง|เขต|ตำบล|หมู่|ม\.|M\.|Khwaeng|Khet|Tambon|Amphoe|Changwat|จ\.|ต\.|อ\.)/iu.test(afterHouse);
    if (houseLead && afterHouse && !streetStartsAdmin) {
      return {
        houseNo: houseLead[1]!,
        moo: "",
        street: afterHouse,
      };
    }
  }
  return { houseNo: rest, moo, street: stripStreetPrefix(road) };
}

/** แยกเลขที่ (ชีต address_line1) กับหมู่/ถนน/ชื่ออาคาร (address_line2) */
export function splitSheetAddressLines(streetLine: string): { line1: string; line2: string } {
  const parts = splitStreetLine(streetLine);
  const roadRaw = parts.street.trim().replace(/[,.\s]+$/u, "").trim();
  let road = "";
  if (roadRaw && !/^[,.\s]+$/u.test(roadRaw)) {
    road = /^(ถนน|ถ\.)/u.test(roadRaw)
      ? roadRaw
      : /[ก-๙]/u.test(roadRaw)
        ? `ถนน${roadRaw}`
        : roadRaw;
  }
  if (road === "ถนน" || /^ถนน[,.\s]*$/u.test(road)) road = "";
  const line1 = parts.houseNo.replace(/\s*ถนน[,.\s]*$/u, "").trim();
  return {
    line1,
    line2: [mooSegment(parts.moo), road].filter(Boolean).join(" ").trim(),
  };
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

  if (!matched && /[a-z]/i.test(body) && postalCode) {
    const english = areasForPostalCode(postalCode)
      .map((area) => ({ area, names: englishAreaNames(area) }))
      .filter(({ names }) =>
        [names.subdistrict, names.district, names.province].every(
          (name) => name && body.toLowerCase().includes(name.toLowerCase()),
        ),
      );
    const specific = english.filter(({ names }) => names.subdistrict.toLowerCase() !== names.district.toLowerCase());
    const hit = english.length === 1 ? english[0] : specific.length === 1 ? specific[0] : undefined;
    if (hit) {
      let streetLine = body;
      for (const name of [hit.names.subdistrict, hit.names.district, hit.names.province, "Khwaeng", "Tambon", "Khet", "Amphoe", "Changwat"]) {
        streetLine = streetLine.replace(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), " ");
      }
      return {
        ...splitStreetLine(streetLine.replace(/\s+/g, " ").trim()),
        subdistrict: hit.names.subdistrict,
        district: hit.names.district,
        province: hit.names.province,
        postalCode,
      };
    }
  }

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
  const english = partsUseEnglishArea(parts);
  const bangkok = isBangkokProvince(parts.province);
  const sub = parts.subdistrict.trim()
    ? english
      ? `${bangkok ? "Khwaeng" : "Tambon"} ${parts.subdistrict.trim()}`
      : subdistrictLabel(parts.province, parts.subdistrict)
    : "";
  const dist = parts.district.trim()
    ? english
      ? `${bangkok ? "Khet" : "Amphoe"} ${parts.district.trim()}`
      : districtLabel(parts.province, parts.district)
    : "";
  const province = english ? parts.province.trim() : provinceLabel(parts.province);
  const postal = parts.postalCode.replace(/\D/g, "").slice(0, 5);
  return [joinStreetParts(parts.houseNo, parts.moo, parts.street), sub, dist, province, postal]
    .filter(Boolean)
    .join(" ");
}

const THAI_ADMIN_IN_ADDRESS =
  /(?:แขวง|เขต|ตำบล|อำเภอ|จังหวัด|ต\.|อ\.|จ\.|กรุงเทพ)/u;
const ENGLISH_ADMIN_IN_ADDRESS =
  /(?:Khwaeng|Tambon|Khet|Amphoe|Changwat|Bangkok)\b/i;

/** แปลงที่อยู่ให้ตรงทำเนียบท้องที่ — คงภาษาไทยหรืออังกฤษตามต้นฉบับ */
export function normalizeStoredThaiAddress(address: string): string {
  const trimmed = address.trim();
  if (!trimmed) return trimmed;
  const thaiAdmin = THAI_ADMIN_IN_ADDRESS.test(trimmed);
  const englishAdmin = ENGLISH_ADMIN_IN_ADDRESS.test(trimmed) || (/\d{5}\s*$/.test(trimmed) && /[a-z]/i.test(trimmed));
  if (!thaiAdmin && !englishAdmin) return trimmed;

  const parts = parseThaiAddressString(trimmed);
  if (!parts.subdistrict && !parts.district && !parts.province && !parts.postalCode) return trimmed;

  const english = partsUseEnglishArea(parts) || (!thaiAdmin && englishAdmin);
  let resolved: ThaiAddressParts = {
    ...parts,
    subdistrict: stripSubdistrictPrefix(parts.subdistrict),
    district: stripDistrictPrefix(parts.district),
    province: isBangkokProvince(parts.province)
      ? english
        ? "Bangkok"
        : "กรุงเทพมหานคร"
      : stripProvincePrefix(parts.province) || parts.province,
  };

  const area =
    matchThaiArea(trimmed) ??
    tryResolveThaiArea(resolved.subdistrict, resolved.district, resolved.province) ??
    tryResolveThaiAreaLoose(resolved.subdistrict, resolved.district, resolved.province, resolved.postalCode);

  if (area) resolved = applyThaiAreaToParts(resolved, area, english);

  const next = composeThaiAddressString(resolved);
  return next === trimmed ? trimmed : next;
}

export function applyThaiAreaToParts(parts: ThaiAddressParts, area: ThaiArea, english = false): ThaiAddressParts {
  const names = areaFieldNames(area, english);
  return {
    ...parts,
    subdistrict: names.subdistrict,
    district: names.district,
    province: names.province,
    postalCode: area.postalCode > 0 ? String(area.postalCode) : parts.postalCode,
  };
}

export function resolvePartsFromSubdistrictInput(parts: ThaiAddressParts): ThaiAddressParts {
  const subdistrict = stripSubdistrictPrefix(parts.subdistrict);
  if (!subdistrict) {
    return { ...parts, subdistrict: "", district: "", province: "", postalCode: "" };
  }
  const area = tryResolveThaiArea(subdistrict, parts.district, parts.province);
  if (area) return applyThaiAreaToParts({ ...parts, subdistrict }, area, areaUsesLatin(subdistrict));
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
  const english = partsUseEnglishArea(parts);
  const names = areaFieldNames(rows[0]!, english);
  const typed = parts.subdistrict.trim();
  const keepSub = typed
    ? rows.find((row) => {
        const rowNames = areaFieldNames(row, english);
        return row.subdistrict === typed || rowNames.subdistrict.toLowerCase() === typed.toLowerCase();
      })
    : undefined;
  const filled = rows.length === 1 ? rows[0]! : keepSub;
  return {
    ...base,
    district: names.district,
    province: names.province,
    subdistrict: filled ? areaFieldNames(filled, english).subdistrict : "",
  };
}

/** พิมพ์ตำบลใหม่ — อำเภอ/จังหวัด/รหัสไปรษณีย์ตั้งเมื่อผู้ใช้เลือกจากรายการเท่านั้น */
export function partsFromSubdistrictTyping(parts: ThaiAddressParts, rawSubdistrict: string): ThaiAddressParts {
  const subdistrict = stripSubdistrictPrefix(rawSubdistrict);
  if (!subdistrict) {
    return { ...parts, subdistrict: "", district: "", province: "", postalCode: "" };
  }
  return { ...parts, subdistrict, district: "", province: "", postalCode: "" };
}