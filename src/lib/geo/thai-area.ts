import areas from "@/data/thai-areas.json";

type AreaRow = [string, string, string, number];

type Area = {
  subdistrict: string;
  district: string;
  province: string;
  postalCode: number;
};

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

const indexed = (areas as AreaRow[]).map((row) => ({
  subdistrict: row[0],
  district: row[1],
  province: row[2],
  postalCode: row[3],
  subKey: thaiKey(row[0]),
  distKey: thaiKey(row[1]),
  provKey: thaiKey(row[2]),
}));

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
    .map((token) => token.replace(/^(แขวง|เขต|ตำบล|อำเภอ|จังหวัด)\s*/u, "").trim())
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
