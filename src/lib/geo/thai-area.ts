/** ตำบล/แขวง + รหัสไปรษณีย์ — กปป. ccaatt.xlsx + ไปรษณีย์ไทย (ดู src/data/thai-areas.meta.json, npm run build:thai-areas) */
import areas from "@/data/thai-areas.json";

type AreaRow = [string, string, string, number, string, string, string, string];

export type ThaiArea = {
  subdistrict: string;
  district: string;
  province: string;
  postalCode: number;
};

type Area = ThaiArea;

const CONS: Record<string, string> = {
  ก: "k",
  ข: "kh",
  ฃ: "kh",
  ค: "kh",
  ฅ: "kh",
  ฆ: "kh",
  ง: "ng",
  จ: "ch",
  ฉ: "ch",
  ช: "ch",
  ซ: "s",
  ฌ: "ch",
  ญ: "y",
  ฎ: "d",
  ฏ: "t",
  ฐ: "th",
  ฑ: "th",
  ฒ: "th",
  ณ: "n",
  ด: "d",
  ต: "t",
  ถ: "th",
  ท: "th",
  ธ: "th",
  น: "n",
  บ: "b",
  ป: "p",
  ผ: "ph",
  ฝ: "f",
  พ: "ph",
  ฟ: "f",
  ภ: "ph",
  ม: "m",
  ย: "y",
  ร: "r",
  ล: "l",
  ว: "w",
  ศ: "s",
  ษ: "s",
  ส: "s",
  ห: "h",
  ฬ: "l",
  อ: "",
  ฮ: "h",
};

/** English names used on receipts for the 77 provinces. */
const PROVINCE_EN: Record<string, string> = {
  bangkok: "กรุงเทพมหานคร",
  "krung thep maha nakhon": "กรุงเทพมหานคร",
  krabi: "กระบี่",
  kanchanaburi: "กาญจนบุรี",
  kalasin: "กาฬสินธุ์",
  "kamphaeng phet": "กำแพงเพชร",
  khonkaen: "ขอนแก่น",
  "khon kaen": "ขอนแก่น",
  chanthaburi: "จันทบุรี",
  chachoengsao: "ฉะเชิงเทรา",
  chonburi: "ชลบุรี",
  "chon buri": "ชลบุรี",
  chainat: "ชัยนาท",
  "chai nat": "ชัยนาท",
  chaiyaphum: "ชัยภูมิ",
  chumphon: "ชุมพร",
  chiangrai: "เชียงราย",
  "chiang rai": "เชียงราย",
  chiangmai: "เชียงใหม่",
  "chiang mai": "เชียงใหม่",
  trang: "ตรัง",
  trat: "ตราด",
  tak: "ตาก",
  nakhonnayok: "นครนายก",
  "nakhon nayok": "นครนายก",
  nakhonpathom: "นครปฐม",
  "nakhon pathom": "นครปฐม",
  nakhonphanom: "นครพนม",
  "nakhon phanom": "นครพนม",
  nakhonratchasima: "นครราชสีมา",
  "nakhon ratchasima": "นครราชสีมา",
  nakhonsithammarat: "นครศรีธรรมราช",
  "nakhon si thammarat": "นครศรีธรรมราช",
  nakhonawan: "นครสวรรค์",
  "nakhon sawan": "นครสวรรค์",
  nonthaburi: "นนทบุรี",
  narathiwat: "นราธิวาส",
  nan: "น่าน",
  "bueng kan": "บึงกาฬ",
  buriram: "บุรีรัมย์",
  "buri ram": "บุรีรัมย์",
  pathumthani: "ปทุมธานี",
  "pathum thani": "ปทุมธานี",
  prachuapkhirikhan: "ประจวบคีรีขันธ์",
  "prachuap khiri khan": "ประจวบคีรีขันธ์",
  prachinburi: "ปราจีนบุรี",
  "prachin buri": "ปราจีนบุรี",
  pattani: "ปัตตานี",
  "phra nakhon si ayutthaya": "พระนครศรีอยุธยา",
  ayutthaya: "พระนครศรีอยุธยา",
  phayao: "พะเยา",
  phangnga: "พังงา",
  "phang nga": "พังงา",
  phatthalung: "พัทลุง",
  phichit: "พิจิตร",
  phitsanulok: "พิษณุโลก",
  phetchaburi: "เพชรบุรี",
  phetchabun: "เพชรบูรณ์",
  phrae: "แพร่",
  phuket: "ภูเก็ต",
  "maha sarakham": "มหาสารคาม",
  mukdahan: "มุกดาหาร",
  maeHongson: "แม่ฮ่องสอน",
  "mae hong son": "แม่ฮ่องสอน",
  yasothon: "ยโสธร",
  yala: "ยะลา",
  roiet: "ร้อยเอ็ด",
  "roi et": "ร้อยเอ็ด",
  ranong: "ระนอง",
  rayong: "ระยอง",
  ratchaburi: "ราชบุรี",
  lopburi: "ลพบุรี",
  "lop buri": "ลพบุรี",
  lampang: "ลำปาง",
  lamphun: "ลำพูน",
  loei: "เลย",
  sisaket: "ศรีสะเกษ",
  "si sa ket": "ศรีสะเกษ",
  sakonnakhon: "สกลนคร",
  "sakon nakhon": "สกลนคร",
  songkhla: "สงขลา",
  satun: "สตูล",
  samutprakan: "สมุทรปราการ",
  "samut prakan": "สมุทรปราการ",
  samutsongkhram: "สมุทรสงคราม",
  "samut songkhram": "สมุทรสงคราม",
  samutsakhon: "สมุทรสาคร",
  "samut sakhon": "สมุทรสาคร",
  "sa kaeo": "สระแก้ว",
  saraburi: "สระบุรี",
  singburi: "สิงห์บุรี",
  "sing buri": "สิงห์บุรี",
  sukhothai: "สุโขทัย",
  suphanburi: "สุพรรณบุรี",
  "suphan buri": "สุพรรณบุรี",
  suratthani: "สุราษฎร์ธานี",
  "surat thani": "สุราษฎร์ธานี",
  surin: "สุรินทร์",
  nongkhai: "หนองคาย",
  "nong khai": "หนองคาย",
  nongbualamphu: "หนองบัวลำภู",
  "nong bua lam phu": "หนองบัวลำภู",
  angthong: "อ่างทอง",
  "ang thong": "อ่างทอง",
  amnatcharoen: "อำนาจเจริญ",
  "amnat charoen": "อำนาจเจริญ",
  udonthani: "อุดรธานี",
  "udon thani": "อุดรธานี",
  uttaradit: "อุตรดิตถ์",
  uthaithani: "อุทัยธานี",
  "uthai thani": "อุทัยธานี",
  ubonratchathani: "อุบลราชธานี",
  "ubon ratchathani": "อุบลราชธานี",
};

const PROVINCE_BY_KEY = new Map(Object.entries(PROVINCE_EN).map(([key, name]) => [key.replace(/[^a-z]/g, ""), name]));

function thaiKey(value: string): string {
  const chars = [...value].filter((char) => CONS[char] != null);
  const parts: string[] = [];
  for (let index = 0; index < chars.length; index++) {
    const char = chars[index]!;
    if (char === "ห" && index + 1 < chars.length) continue;
    const piece = CONS[char];
    if (piece) parts.push(piece);
  }
  return parts.join("");
}

function englishKey(value: string): string {
  const text = value.toLowerCase().replace(/[^a-z]/g, "");
  const parts: string[] = [];
  for (let index = 0; index < text.length; ) {
    const pair = text.slice(index, index + 2);
    if (pair === "kh" || pair === "ph" || pair === "th" || pair === "ch" || pair === "ng") {
      parts.push(pair);
      index += 2;
      continue;
    }
    const char = text[index]!;
    if (!"aeiouh".includes(char)) parts.push(char);
    index += 1;
  }
  return parts.join("");
}

function tokenKey(token: string): string {
  return /[ก-๙]/.test(token) ? thaiKey(token) : englishKey(token);
}

function foldLatin(value: string): string {
  return value
    .toLowerCase()
    .replace(/kh/g, "k")
    .replace(/ph/g, "p")
    .replace(/th/g, "t")
    .replace(/d/g, "t")
    .replace(/[^a-z]/g, "")
    .replace(/[aeiou]/g, "");
}

function stripAreaPrefix(value: string): string {
  return value.trim().replace(/^(?:แขวง|เขต|ตำบล|อำเภอ|จังหวัด|ต\.|อ\.|จ\.|(?:khwaeng|tambon|khet|amphoe|changwat)\s+)\s*/iu, "");
}

const indexed = (areas as AreaRow[]).map((row) => ({
  subdistrict: row[0],
  district: row[1],
  province: row[2],
  postalCode: row[3],
  enSubdistrict: row[5] ?? "",
  enDistrict: row[6] ?? "",
  enProvince: row[7] ?? "",
  subKey: thaiKey(row[0]),
  distKey: thaiKey(row[1]),
  provKey: thaiKey(row[2]),
  enFold: foldLatin(row[5] ?? ""),
}));

const byPostalCode = (() => {
  const map = new Map<number, ThaiArea[]>();
  for (const row of indexed) {
    const area: ThaiArea = {
      subdistrict: row.subdistrict,
      district: row.district,
      province: row.province,
      postalCode: row.postalCode,
    };
    const bucket = map.get(row.postalCode);
    if (bucket) bucket.push(area);
    else map.set(row.postalCode, [area]);
  }
  return map;
})();

function indexedArea(area: ThaiArea) {
  return indexed.find(
    (row) =>
      row.subdistrict === area.subdistrict &&
      row.district === area.district &&
      row.province === area.province,
  );
}

export function englishSubdistrictName(area: ThaiArea): string {
  return indexedArea(area)?.enSubdistrict ?? "";
}

export function englishAreaNames(area: ThaiArea): Pick<ThaiArea, "subdistrict" | "district" | "province"> {
  const row = indexedArea(area);
  return {
    subdistrict: row?.enSubdistrict || area.subdistrict,
    district: row?.enDistrict || area.district,
    province: row?.enProvince || area.province,
  };
}

export function isBangkokProvince(province: string): boolean {
  const name = province.trim();
  return name === "กรุงเทพมหานคร" || name.toLowerCase() === "bangkok";
}

export function areaUsesLatin(value: string): boolean {
  return /[a-z]/i.test(value);
}

export function areasForPostalCode(code: string | number): ThaiArea[] {
  const digits = String(code).replace(/\D/g, "");
  if (digits.length !== 5) return [];
  const postal = Number(digits);
  if (!Number.isFinite(postal)) return [];
  return byPostalCode.get(postal) ?? [];
}

function dedupeAreas(rows: ThaiArea[], limit: number): ThaiArea[] {
  const seen = new Set<string>();
  const hits: ThaiArea[] = [];
  for (const row of rows) {
    const id = `${row.subdistrict}\0${row.district}\0${row.province}`;
    if (seen.has(id)) continue;
    seen.add(id);
    hits.push(row);
    if (hits.length >= limit) break;
  }
  return hits;
}

/** ค้นหาตำบล/แขวงจากข้อความ — จำกัดด้วยรหัสไปรษณีย์เมื่อระบุครบ 5 หลัก */
function matchesEnglishSubdistrict(enSubdistrict: string, enFold: string, raw: string): boolean {
  const needle = raw.toLowerCase();
  const folded = foldLatin(raw);
  return (
    enSubdistrict.toLowerCase().includes(needle) ||
    (folded.length >= 3 && enFold.startsWith(folded))
  );
}

export function searchSubdistrictAreas(query: string, limit = 12, postalCode = ""): ThaiArea[] {
  const raw = stripAreaPrefix(query);
  const digits = postalCode.replace(/\D/g, "");
  const postalNum = digits.length === 5 ? Number(digits) : null;
  if (raw.length < 1) {
    if (postalNum == null) return [];
    return dedupeAreas(areasForPostalCode(postalCode), limit);
  }
  const latin = /[a-z]/i.test(raw);
  const key = latin ? "" : thaiKey(raw);
  return dedupeAreas(
    indexed
      .filter((row) => {
        if (postalNum != null && row.postalCode !== postalNum) return false;
        if (latin) return matchesEnglishSubdistrict(row.enSubdistrict, row.enFold, raw);
        return (
          row.subdistrict.includes(raw) || (key.length > 0 && (row.subKey.startsWith(key) || row.subKey === key))
        );
      })
      .map((row) => ({
        subdistrict: row.subdistrict,
        district: row.district,
        province: row.province,
        postalCode: row.postalCode,
      })),
    limit,
  );
}

export type PostalCodeOption = { name: string; area: ThaiArea };

/** รหัสไปรษณีย์ที่ขึ้นต้นด้วยตัวเลขที่พิมพ์ (สำหรับ combobox) */
export function searchPostalCodeOptions(prefix: string, limit = 12): PostalCodeOption[] {
  const digits = prefix.replace(/\D/g, "").slice(0, 5);
  if (digits.length < 1) return [];
  const seen = new Set<number>();
  const hits: PostalCodeOption[] = [];
  for (const row of indexed) {
    const postal = row.postalCode;
    const text = String(postal);
    if (!text.startsWith(digits)) continue;
    if (seen.has(postal)) continue;
    seen.add(postal);
    hits.push({
      name: text,
      area: {
        subdistrict: row.subdistrict,
        district: row.district,
        province: row.province,
        postalCode: postal,
      },
    });
    if (hits.length >= limit) break;
  }
  return hits;
}

/** ตำบล/แขวงชื่อตรงทุกแถว (ชื่อซ้ำข้ามอำเภอได้) */
export function areasForExactSubdistrict(subdistrict: string): ThaiArea[] {
  const sub = stripAreaPrefix(subdistrict).replace(/^(?:แขวง|ตำบล|ต\.)\s*/u, "");
  if (!sub) return [];
  const folded = foldLatin(sub);
  const needle = sub.toLowerCase();
  return dedupeAreas(
    indexed
      .filter((row) => {
        if (row.subdistrict === sub) return true;
        if (row.enSubdistrict.toLowerCase() === needle) return true;
        return folded.length >= 6 && row.enFold === folded;
      })
      .map((row) => ({
        subdistrict: row.subdistrict,
        district: row.district,
        province: row.province,
        postalCode: row.postalCode,
      })),
    100,
  );
}

function areaAsThai(row: (typeof indexed)[number]): ThaiArea {
  return {
    subdistrict: row.subdistrict,
    district: row.district,
    province: row.province,
    postalCode: row.postalCode,
  };
}

function looseNameMatch(typed: string, thai: string, english: string): boolean {
  const name = stripAreaPrefix(typed);
  if (!name) return false;
  if (name === thai || name.toLowerCase() === english.toLowerCase()) return true;
  if (/[ก-๙]/u.test(name)) {
    const key = thaiKey(name);
    return Boolean(key) && key === thaiKey(thai);
  }
  const folded = foldLatin(name);
  return folded.length >= 4 && folded === foldLatin(english);
}

function looseDistrictMatch(typed: string, row: (typeof indexed)[number]): boolean {
  const dist = stripAreaPrefix(typed).replace(/^(?:เขต|อำเภอ|อ\.)\s*/u, "");
  if (!dist) return true;
  if (looseNameMatch(dist, row.district, row.enDistrict)) return true;
  if (dist === "เมือง" && row.district.startsWith("เมือง")) return true;
  return /^mueang$/i.test(dist) && /^mueang\b/i.test(row.enDistrict);
}

function looseProvinceMatch(typed: string, row: (typeof indexed)[number]): boolean {
  const prov = stripAreaPrefix(typed).replace(/^(?:จังหวัด|จ\.)\s*/u, "");
  if (!prov) return true;
  return looseNameMatch(prov, row.province, row.enProvince);
}

/** คืนทำเนียบเมื่อระบุตำบลได้ชัดเจนข้อเดียว (หรือตัดด้วยอำเภอ/จังหวัด) */
export function tryResolveThaiArea(subdistrict: string, district = "", province = ""): ThaiArea | null {
  const candidates = areasForExactSubdistrict(subdistrict);
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0]!;
  const dist = district.trim().replace(/^(?:เขต|อำเภอ|อ\.)\s*/u, "");
  const prov = province.trim().replace(/^(?:จังหวัด|จ\.)\s*/u, "");
  if (!dist && !prov) return null;
  const narrowed = candidates.filter((row) => {
    const english = englishAreaNames(row);
    if (dist && row.district !== dist && english.district.toLowerCase() !== dist.toLowerCase()) return false;
    if (prov && row.province !== prov && english.province.toLowerCase() !== prov.toLowerCase()) return false;
    return true;
  });
  return narrowed.length === 1 ? narrowed[0]! : null;
}

/** จับชื่อเพี้ยนจาก OCR เมื่อรหัสไปรษณีย์หรืออำเภอ/จังหวัดตัดเหลือข้อเดียว */
export function tryResolveThaiAreaLoose(
  subdistrict: string,
  district = "",
  province = "",
  postalCode = "",
): ThaiArea | null {
  const exact = tryResolveThaiArea(subdistrict, district, province);
  if (exact) return exact;
  const sub = stripAreaPrefix(subdistrict);
  if (!sub) return null;
  const postalRows = areasForPostalCode(postalCode);
  const pool = postalRows.length > 0 ? postalRows : indexed.map(areaAsThai);
  const hits = pool.filter((area) => {
    const row = indexedArea(area);
    if (!row) return false;
    if (!looseNameMatch(sub, row.subdistrict, row.enSubdistrict)) return false;
    if (!looseDistrictMatch(district, row)) return false;
    if (!looseProvinceMatch(province, row)) return false;
    return true;
  });
  const unique = dedupeAreas(hits, 8);
  if (unique.length === 1) return unique[0]!;
  if (postalRows.length === 0 && unique.length !== 1) return null;
  return unique.length === 1 ? unique[0]! : null;
}

function provinceOf(token: string): string {
  const compact = token.toLowerCase().replace(/[^a-z]/g, "");
  if (PROVINCE_BY_KEY.has(compact)) return PROVINCE_BY_KEY.get(compact)!;
  const key = tokenKey(token);
  return indexed.find((row) => row.provKey === key)?.province ?? "";
}

/** Match a receipt line to a subdistrict using the local Thai area table. */
export function matchThaiArea(line: string): Area | null {
  const tokens = line
    .split(/[,|/]/)
    .map((token) => token.replace(/^(?:แขวง|เขต|ตำบล|อำเภอ|จังหวัด|ต\.|อ\.|จ\.)\s*/u, "").trim())
    .filter((token) => token.length >= 3);
  if (tokens.length === 0) return null;
  const keys = tokens.map((token) => ({ token, key: tokenKey(token), province: provinceOf(token) }));
  const provinceNames = keys.map((item) => item.province).filter(Boolean);
  const ranked = indexed
    .map((row) => {
      const subToken = keys.find((item) => item.key && item.key === row.subKey);
      const distToken = keys.find((item) => item.key && item.key === row.distKey && item.token !== subToken?.token);
      if (!subToken || !distToken) return null;
      if (provinceNames.length > 0 && !provinceNames.includes(row.province)) return null;
      return row;
    })
    .filter((row) => row != null);
  const hit = ranked[0];
  if (!hit) return null;
  return {
    subdistrict: hit.subdistrict,
    district: hit.district,
    province: hit.province,
    postalCode: hit.postalCode,
  };
}

export function formatThaiArea(area: Area, source = ""): string {
  const bangkok = area.province === "กรุงเทพมหานคร";
  const sub = `${bangkok ? "แขวง" : "ตำบล"}${area.subdistrict}`;
  const dist = `${bangkok ? "เขต" : "อำเภอ"}${area.district}`;
  const province = bangkok ? area.province : `จังหวัด${area.province}`;
  const street = streetBits(source);
  const postal = area.postalCode > 0 ? String(area.postalCode) : "";
  return [street, sub, dist, province, postal].filter(Boolean).join(" ");
}

function streetBits(source: string): string {
  const soi = source.match(/(?:ซอย|soi)\s*[^,]*/i)?.[0]?.trim() ?? "";
  const road = source.match(/(?:ถนน|ถ\.|road)\s*[^,]*/i)?.[0]?.trim() ?? "";
  return [road, soi].filter(Boolean).join(" ");
}

/** Thai address when the line names a known subdistrict, otherwise the line itself when it already reads as an address. */
export function readAddressLine(line: string): string {
  if (!/[,/]|(?:แขวง|เขต|ตำบล|อำเภอ|จังหวัด|ซอย|ถนน)/u.test(line)) return "";
  const area = matchThaiArea(line);
  if (area) return formatThaiArea(area, line);
  if (/(แขวง|เขต|ตำบล|อำเภอ|จังหวัด|ซอย|ถนน)\s*\S/u.test(line) && line.length <= 160) return line.trim();
  return "";
}
