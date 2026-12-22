import { isBangkokProvince, type ThaiArea } from "@/lib/geo/thai-area";

/** ตำบล / แขวง — กรุงเทพใช้ แขวง ต่างจังหวัดใช้ ต. */
export function subdistrictLabel(province: string, subdistrict: string): string {
  const name = subdistrict.trim();
  if (!name) return "";
  return isBangkokProvince(province) ? `แขวง${name}` : `ต.${name}`;
}

/** เขต (กรุงเทพ) / อำเภอ (ต่างจังหวัด) */
export function districtLabel(province: string, district: string): string {
  const name = district.trim();
  if (!name) return "";
  return isBangkokProvince(province) ? `เขต${name}` : `อ.${name}`;
}

/** จังหวัด — กรุงเทพไม่ใส่ จ. */
export function provinceLabel(province: string): string {
  const name = province.trim();
  if (!name) return "";
  return isBangkokProvince(name) ? name : `จ.${name}`;
}

export function formatThaiAreaSummary(area: ThaiArea): string {
  return [
    subdistrictLabel(area.province, area.subdistrict),
    districtLabel(area.province, area.district),
    provinceLabel(area.province),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function formatEnglishAreaSummary(names: Pick<ThaiArea, "subdistrict" | "district" | "province">): string {
  const bangkok = isBangkokProvince(names.province);
  return [
    names.subdistrict && `${bangkok ? "Khwaeng" : "Tambon"} ${names.subdistrict}`,
    names.district && `${bangkok ? "Khet" : "Amphoe"} ${names.district}`,
    names.province,
  ]
    .filter(Boolean)
    .join(" · ");
}

const SUB_PREFIX_RE = /^(?:แขวง|ตำบล|ต\.)\s*/u;
const DIST_PREFIX_RE = /^(?:เขต|อำเภอ|อ\.)\s*/u;
const PROV_PREFIX_RE = /^(?:จังหวัด|จ\.)\s*/u;

export function stripSubdistrictPrefix(value: string): string {
  return value.trim().replace(SUB_PREFIX_RE, "");
}

export function stripDistrictPrefix(value: string): string {
  return value.trim().replace(DIST_PREFIX_RE, "");
}

export function stripProvincePrefix(value: string): string {
  return value.trim().replace(PROV_PREFIX_RE, "");
}

export function legacySubdistrictLabels(province: string, subdistrict: string): string[] {
  const bangkok = isBangkokProvince(province);
  return [
    subdistrictLabel(province, subdistrict),
    `${bangkok ? "แขวง" : "ตำบล"}${subdistrict}`,
  ];
}

export function legacyDistrictLabels(province: string, district: string): string[] {
  const bangkok = isBangkokProvince(province);
  return [
    districtLabel(province, district),
    `${bangkok ? "เขต" : "อำเภอ"}${district}`,
    bangkok ? "" : `เขต${district}`,
  ].filter(Boolean);
}

export function legacyProvinceLabels(province: string): string[] {
  if (isBangkokProvince(province)) return [province];
  return [provinceLabel(province), `จังหวัด${province}`, province];
}