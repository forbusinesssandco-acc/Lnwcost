import { SUPPLIER_LABEL } from "@/constants/supplier-display";
import { normalizeFlexibleDate } from "@/lib/dates";
import { splitCatalogPartyNameAndBranch } from "@/lib/parties/party-catalog-name";
import { parseBranchFromText, parseListedVendorOffices, type ListedPartyOffice } from "@/lib/party-branch";
import { contactPersonOnly } from "@/lib/parties/seller-from-draft";
import type { DraftPayment } from "@/types/procurement";

const VENDOR_PARTY_LABELS = ["ผู้ขาย", SUPPLIER_LABEL] as const;

const COUNTERPARTY_FIELD_STOP =
  /(?:ผู้ติดต่อ|ที่อยู่|(?<![A-Za-z])โทร|อีเมล|เลขประจำตัว|เงื่อนไข|company\s+limited)/i;

export interface DocumentFacts {
  sellerAddress: string;
  sellerBranch: string;
  sellerBranchCode: string;
  sellerBranchExtra: string;
  sellerTaxId: string;
  sellerPhone: string;
  sellerMobile: string;
  sellerEmail: string;
  sellerWebsite: string;
  salesperson: string;
  customerName: string;
  customerBranch: string;
  customerBranchCode: string;
  customerAddress: string;
  customerTaxId: string;
  customerPhone: string;
  customerEmail: string;
  referenceNo: string;
  validityText: string;
  dueDate: string;
  whtAmount: string;
  paymentAmount: string;
  preparedBy: string;
  preparedAt: string;
  approvedBy: string;
  approvedAt: string;
  receivedBy: string;
  receivedAt: string;
}

export const EMPTY_FACTS: DocumentFacts = {
  sellerAddress: "",
  sellerBranch: "",
  sellerBranchCode: "",
  sellerBranchExtra: "",
  sellerTaxId: "",
  sellerPhone: "",
  sellerMobile: "",
  sellerEmail: "",
  sellerWebsite: "",
  salesperson: "",
  customerName: "",
  customerBranch: "",
  customerBranchCode: "",
  customerAddress: "",
  customerTaxId: "",
  customerPhone: "",
  customerEmail: "",
  referenceNo: "",
  validityText: "",
  dueDate: "",
  whtAmount: "",
  paymentAmount: "",
  preparedBy: "",
  preparedAt: "",
  approvedBy: "",
  approvedAt: "",
  receivedBy: "",
  receivedAt: "",
};

function cleanMoney(value: string): string {
  return value.replace(/,/g, "").trim();
}

const THAI_MONTHS: Record<string, string> = {
  มกราคม: "01",
  กุมภาพันธ์: "02",
  มีนาคม: "03",
  เมษายน: "04",
  พฤษภาคม: "05",
  มิถุนายน: "06",
  กรกฎาคม: "07",
  สิงหาคม: "08",
  กันยายน: "09",
  ตุลาคม: "10",
  พฤศจิกายน: "11",
  ธันวาคม: "12",
};

export function thaiLongDate(value: string): string {
  const match = value.match(/(\d{1,2})\s+(มกราคม|กุมภาพันธ์|มีนาคม|เมษายน|พฤษภาคม|มิถุนายน|กรกฎาคม|สิงหาคม|กันยายน|ตุลาคม|พฤศจิกายน|ธันวาคม)\s+(\d{4})/);
  if (!match) return "";
  let year = Number(match[3]);
  if (year > 2400) year -= 543;
  const month = THAI_MONTHS[match[2] ?? ""] ?? "";
  if (!month || !Number.isFinite(year)) return "";
  return `${year}-${month}-${match[1]!.padStart(2, "0")}`;
}

function toIsoDate(value: string): string {
  return normalizeFlexibleDate(value);
}

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const key = value.trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(key);
  }
  return result;
}

/** PDF ไทยบางไฟล์แยกสระอำ และใช้ É/Ê/Í แทนวรรณยุกต์ในเลเยอร์ข้อความ */
export function normalizePdfThaiText(text: string): string {
  return text
    .replace(/\u0E4D\u0E32/g, "ำ")
    .replace(/าํ/g, "ำ")
    .replace(/จํา/g, "จำ")
    .replace(/สํา/g, "สำ")
    .replace(/ทํา/g, "ทำ")
    .replace(/ำา/g, "ำ")
    .replace(/([าำ])([\u0E48-\u0E4B])/g, "$2$1")
    .replace(/\)([\u0E48-\u0E4B])/g, "$1)")
    .replace(/\u00C9/g, "่")
    .replace(/\u00CA/g, "้")
    .replace(/\u00CD/g, "์")
    .replace(/\u0478/g, "้")
    .replace(/\u0477/g, "่")
    .replace(/\u04DF/g, "้")
    .replace(/\u0E4D([\u0E48-\u0E4B])\u0E32/g, "$1ำ");
}

/** เลเยอร์ข้อความ PDF เอกสารออกเอง (ฟอนต์ไทยบางชุดใช้ Latin stand-in เช่น ˠ Ǩ) */
function repairIssuedDocPdfGlyphs(text: string): string {
  return text
    .replace(/ซัพพล[\u01E8Ǩˠˣ\u0E48-\u0E4B]*ยเออร์/g, SUPPLIER_LABEL)
    .replace(/ใบสั[\u02E0ˠˣ]?งซื[\u02E0ˣˠ]?อ/g, "ใบสั่งซื้อ")
    .replace(/เลขที[\u02E0ˠ]/g, "เลขที่")
    .replace(/วันที[\u02E0ˠ]/g, "วันที่")
    .replace(/ที[\u02E0ˠ]อยู่/g, "ที่อยู่")
    .replace(/อ้[\u01E8Ǩˠ]งอิง/g, "อ้างอิง")
    .replace(/ชิ[\u02E0ˣˠ]น/g, "ชิ้น")
    .replace(/เอ็นจิเนียริ[\u02E0ˠ]ง/g, "เอ็นจิเนียริ่ง")
    .replace(/โซลูชั[\u02E0ˠ]นส์/g, "โซลูชั่นส์")
    .replace(/จำ[\u01E8Ǩˠ]กัด/g, "จำกัด")
    .replace(/มห[\u01E8Ǩˠ]นคร/g, "มหานคร")
    .replace(/ทับย[\u01E8Ǩˠ]ว/g, "ทับยาว")
    .replace(/เขตล[\u01E8Ǩˠ]ดกระบัง/g, "เขตลาดกระบัง")
    .replace(/ประจำ[\u01E8Ǩˠ]ตัว/g, "ประจำตัว")
    .replace(/เสียภ[\u01E8Ǩˠ]ษี/g, "เสียภาษี")
    .replace(/สำ[\u01E8Ǩˠ]นักง[\u01E8Ǩˠ]น/g, "สำนักงาน");
}

/** คำที่ PaddleOCR อ่านเพี้ยนซ้ำบนใบเสนอราคาไทย */
export function repairThaiQuoteOcr(text: string): string {
  return repairIssuedDocPdfGlyphs(normalizePdfThaiText(text))
    .replace(/จนนหลวงแพ่ง/g, "ถนนหลวงแพ่ง")
    .replace(/กรุงเทพมหานกร/g, "กรุงเทพมหานคร")
    .replace(/ปทุมรานี/g, "ปทุมธานี")
    .replace(/เขดลาคกระบั้ง/g, "เขตลาดกระบัง")
    .replace(/กลองสาม/g, "คลองสาม")
    .replace(/กลองหลวง/g, "คลองหลวง")
    .replace(/ศุจประตูร/g, "ศุขประยูร")
    .replace(/บ\.เอ ปี ในน์/g, "บ.เอ บี ไนน์")
    .replace(/ศ\.คลองสาม/g, "ต.คลองสาม")
    .replace(/ธ\.คลองหลวง/g, "อ.คลองหลวง")
    .replace(/9\.ปทุมธานี/g, "จ.ปทุมธานี")
    .replace(/อ\.\s*ศุขประยูร/g, "ถ. ศุขประยูร")
    .replace(/ค\.คลองนา/g, "ต.คลองนา")
    .replace(/เลยบัญชิ/g, "เลขบัญชี")
    .replace(/เลยที่/g, "เลขที่")
    .replace(/ลำคับ/g, "ลำดับ")
    .replace(/พิวีซี/g, "พีวีซี")
    .replace(/บี ในน์/g, "บี ไนน์")
    .replace(/รวมทั้งส้น/g, "รวมทั้งสิ้น")
    .replace(/คงสมอรรอ/g, "คงสมอรรถ")
    .replace(/กำหนดอื่นราดา/g, "กำหนดยืนราคา")
    .replace(/กสึกร/g, "กสิกร")
    .replace(/โnsศัwท์/g, "โทรศัพท์")
    .replace(/หมายเหต(?![ุู])/g, "หมายเหตุ")
    .replace(/สปิด/g, "สปีด")
    .replace(/(0\d{1,2}-\d{3,4}-\d{3})[oO](?=\b|[A-Za-zก-๙])/g, "$10")
    .replace(
      /(email\s*[:：]\s*[A-Z0-9._%+-]+?)a((?:hotmail|gmail|yahoo|outlook|live)\.(?:com|co\.th))/gi,
      "$1@$2",
    );
}

/** คำต่อท้ายนิติบุคคล — ต้องเป็นคำเดียวและมีช่องว่างหน้าเสมอ (มาตรฐาน DBD) */
export function normalizeThaiCompanySuffix(name: string): string {
  let text = normalizePdfThaiText(name);
  text = text.replace(/\s+จาํ\s*กัด/g, " จำกัด");
  text = text.replace(/\s+จำ\s+กัด/g, " จำกัด");
  text = text.replace(/(\S)จำกัด/g, "$1 จำกัด");
  return text.replace(/\s+/g, " ").trim();
}

/** ชื่อบุคคลจาก OCR — ไม่ใช้กฎ suffix นิติบุคคล */
export function normalizeThaiPersonOcr(text: string): string {
  let t = text.replace(/[\uFFFD]/g, "");
  t = t
    .replace(/เกียรตศิ\s*กั\s*ด.{0,2}\s*ิ?/gi, "เกียรติศักดิ์")
    .replace(/กฤตยา(?:นาํ|นำ)\s*สิน/gi, "กฤตยานำสิน")
    .replace(/ศิ\s*กั\s*ด.{0,2}\s*ิ?/g, "ศักดิ์");
  t = t.replace(/าํ/g, "ำ");
  t = t.replace(/([ก-๙]{2,})นำ\s+สิน/g, "$1นำสิน");
  t = t.replace(/(ศักดิ์)([ก-ฮ])/g, "$1 $2");
  return t.replace(/\s+/g, " ").trim();
}

/** ฝ่ายขาย = แผนกผู้ติดต่อ ไม่ใช่ชื่อคน */
export function stripSalesDepartmentLabel(text: string): string {
  let t = text.replace(/\s+/g, " ").trim();
  if (!t) return "";
  if (/^ฝ่ายบริการลูกค้า/i.test(t)) return "";
  if (/^(?:ฝ่ายขาย|ฝ่\s*ายขาย|ผู้จัดการฝ่ายขาย|ผจก\.?\s*ฝ่ายขาย)$/i.test(t)) return "";
  t = t.replace(/^\s*(?:ฝ่ายขาย|ฝ่\s*ายขาย)\s+/i, "");
  t = t.replace(/\s+ผู้จัดการ\s*ฝ่ายขาย.*$/i, "").trim();
  t = t.replace(/\s+ผจก\.?\s*ฝ่ายขาย.*$/i, "").trim();
  return t;
}

function stripTrailingPhoneFromContact(text: string): string {
  return text
    .replace(/\s+(?:0\d[\d\s-]{8,}|\+66[\d\s()-]{8,}).*$/i, "")
    .replace(/[:：,.\s]+$/, "")
    .trim();
}

function contactNameFromOcrContactLine(raw: string): string {
  const trimmed = stripTrailingPhoneFromContact(raw.replace(/\s+/g, " ").trim());
  if (!trimmed) return "";
  return contactPersonOnly(normalizeThaiPersonOcr(stripSalesDepartmentLabel(trimmed)));
}

function extractSalespersonFromMarkdown(markdown: string): string {
  const colonContact = markdown.match(/ผู้ติดต่อ\s*[:：]\s*([^\n|]{2,60})/)?.[1]?.trim() ?? "";
  if (colonContact) {
    const name = contactNameFromOcrContactLine(colonContact);
    if (name) return name;
  }

  for (const match of markdown.matchAll(
    /(?:ผู้ติดต่อกลับ|ติดต่อกลับ|ตอบกลับ(?:มาที่)?)\s*[:：]?\s*([^\n|]{2,80})/gi,
  )) {
    const name = contactNameFromOcrContactLine(match[1]?.trim() ?? "");
    if (name) return name;
  }

  const fromEn =
    markdown.match(/\bFrom\s*\n\s*([A-Za-z][A-Za-z.'-]{1,30}(?: [A-Za-z][A-Za-z.'-]{1,30}){0,2})\s*\n/i)?.[1]?.trim() ?? "";
  if (fromEn) return fromEn.replace(/\s+/g, " ").trim();

  const preparedBlock = markdown.match(/เสนอราคาโดย(?:\s*\/\s*Prepa[ir]+ed\s*By)?\s*\r?\n([\s\S]{0,260})/i)?.[1] ?? "";
  for (const line of preparedBlock.split(/\r?\n/).slice(0, 5)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^(?:ถึง|TO\b|ที่อยู่|ADDRESS|วัน|โทร|Tel|ใบ|เลข|เรียน|ATTN|บริษัท|หจก|ห้างหุ้นส่วน|\d)/i.test(trimmed)) {
      continue;
    }
    if (trimmed.length >= 2 && trimmed.length <= 40 && !/\d/.test(trimmed) && !/บริษัท|จำกัด|LIMITED/i.test(trimmed)) {
      const cleaned = contactNameFromOcrContactLine(trimmed);
      if (cleaned) return cleaned;
    }
  }

  const kiatisak = markdown.match(/\bKiatisak\s*\(\s*([^)\n|]{4,100})\s*\)/i)?.[1]?.trim() ?? "";
  if (kiatisak) return normalizeThaiPersonOcr(stripSalesDepartmentLabel(kiatisak));

  const tableName = markdown.match(/([ก-๙][ก-๙\s]{6,50}(?:นาํ|นำ)\s*สิน)\s+Cash/i)?.[1]?.trim() ?? "";
  if (tableName) return normalizeThaiPersonOcr(tableName);

  const signFooter = markdown.match(
    /ขอแสดงความ[^\n|]{0,16}ถือ[^\n|]{0,24}\b([A-Za-z]{3,20})\s*\(\s*([^)\n|]{4,80})\s*\)/i,
  );
  if (signFooter?.[2]) return normalizeThaiPersonOcr(stripSalesDepartmentLabel(signFooter[2]));

  const quotedBy = markdown.match(
    /((?:นางสาว|นาง|นาย)\s*[ก-๙]{2,20}\s+[ก-๙]{2,30})(?:\s+(?:โทร|โดร)\.?|\s*$)/,
  )?.[1];
  if (quotedBy) return normalizeThaiPersonOcr(quotedBy);

  for (const match of markdown.matchAll(/\b([A-Za-z]{3,20})\s*\(\s*([^)\n|]{4,80})\s*\)/g)) {
    const thai = match[2]?.trim() ?? "";
    if (/[ก-๙]{4,}/.test(thai) && !/บริษัท|จำกัด|หจก|ฝ่ายขาย/.test(thai)) {
      return normalizeThaiPersonOcr(stripSalesDepartmentLabel(thai));
    }
  }

  const titled =
    markdown.match(/\(\s*((?:นาย|นางสาว|นาง|Mr\.|Ms\.)[^)]{2,80})\)/)?.[1]?.trim() ?? "";
  if (titled) return normalizeThaiPersonOcr(stripSalesDepartmentLabel(titled));

  const afterQuoteNo = markdown.match(/Q[A-Z]?\d{6,}\s+([ก-๙][^\n|]{1,40})/)?.[1]?.trim() ?? "";
  return afterQuoteNo ? normalizeThaiPersonOcr(stripSalesDepartmentLabel(afterQuoteNo)) : "";
}

/** Common OCR glitches on Thai party names in scanned quotations. */
export function normalizeThaiPartyOcr(text: string): string {
  return normalizeThaiCompanySuffix(
    text
      .replace(/บรษิ\s*ัท/g, "บริษัท")
      .replace(/บรษิัท/g, "บริษัท")
      .replace(/โซลูชั\s*ิ\s*นส์/gi, "โซลูชั่นส์")
      .replace(/เอ็นจเิ\s*นียร\s*ง/gi, "เอ็นจิเนียริ่ง")
      .replace(/คั[ฝฟพ]เวอรซ์\s*ายน์/gi, "คัฟเวอร์ซายน์")
      .replace(/คัฟเวอร์ชายน์/gi, "คัฟเวอร์ซายน์")
      .replace(/ศูจิตา/g, "ศุฐิศา")
      .replace(/ชูฐิศา/g, "ศุฐิศา")
      .replace(/เอ็นซิเนิยริ่ง/g, "เอ็นจิเนียริ่ง")
      .replace(/โซลูซันส์/g, "โซลูชั่นส์")
      .replace(/เค\.เค\.?อินเตอร์เนชั[น่]+แนล/g, "เค.เค.อินเตอร์เนชั่นแนล"),
  );
}

/** Notes and spoken baht amounts are not part of the product title. */
export function stripProductLineNoise(name: string): string {
  let text = name.trim();
  text = text.replace(/\s*หมายเหตุ[^\n|]*$/i, "").trim();
  text = text.replace(/\s+(?:สามหมื่น|สามหมื)[^\n|]{0,120}บาทถ้วน[^\n|]*$/i, "").trim();
  return text;
}

export function splitProductSpec(name: string): { name: string; spec: string } {
  const match = name.match(/^(.+?)\s+((?:SS\d|SUS\d|Dia\d).+)$/i);
  if (!match?.[1] || !match[2]) return { name: name.trim(), spec: "" };
  return { name: match[1].trim(), spec: match[2].trim() };
}

const PARTY_LABELS = new Set([
  "ผู้ขาย",
  SUPPLIER_LABEL,
  "ที่อยู่",
  "เลขประจำตัวผู้เสียภาษี",
  "โทร",
  "ผู้ติดต่อ",
  "วันที่กำหนดส่ง",
  "เงื่อนไขการชำระ",
  "ผู้สั่งซื้อ",
]);

const NON_ADDRESS_LINE =
  /^(?:ขนส่งโดย|TRANSFER\s*BY|email\s*address|ADDRESS\s*[:：]?\s*$|AT\s*TN|เรียน\s*\/|ถึง\s*\/\s*TO)/i;

/** ตัดป้ายขนส่งและบรรทัดที่ไม่ใช่ที่อยู่ — หลัง OCR จากใบเสนอราคาแบบสองภาษา */
export function cleanPartyAddress(raw: string): string {
  return raw
    .split(/\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line && !NON_ADDRESS_LINE.test(line) && !PARTY_LABELS.has(line))
    .join("\n")
    .trim();
}

/** ส่วนบนของใบ — ก่อนบล็อกลูกค้า (ถึง / TO) */
export function vendorMarkdownSlice(markdown: string): string {
  const beforeBuyer = markdown.split(/\n\s*(?:ถึง|TO)\s*(?:\/\s*TO)?\s*[:：]/i)[0] ?? markdown;
  const beforeCustomer = beforeBuyer.split(/\bCustomer\s*:/i)[0] ?? beforeBuyer;
  return beforeCustomer.split(/[ซช]ื่?อลูกค้า/i)[0] ?? beforeCustomer;
}

/** ใบเสนอราคาอังกฤษ — หัวผู้ขายก่อนป้าย Company (ฝั่งผู้ซื้อ) */
export function englishVendorSlice(markdown: string): string {
  const base = vendorMarkdownSlice(markdown);
  const company = base.search(/\nCompany\s*\n/i);
  return company >= 0 ? base.slice(0, company) : base;
}

/** Swift / columnar quotes: **Seller : …** … **company limited** on one Anydoc line */
export function extractInterleavedSellerName(markdown: string): string {
  const vendor = englishVendorSlice(markdown);
  const hit = vendor.match(/\*\*Seller\s*:\s*([^*]+?)\s*\*\*/i);
  if (!hit?.[1]?.trim()) return "";
  let name = hit[1].replace(/\s+/g, " ").trim();
  const line = vendor.split(/\r?\n/).find((row) => /\*\*Seller\s*:/i.test(row)) ?? vendor;
  if (/\*\*company limited\*\*/i.test(line) && !/\blimited\b/i.test(name)) {
    name = `${name} company limited`;
  }
  return name;
}

export function extractEnglishSupplierName(markdown: string): string {
  const vendor = englishVendorSlice(markdown);
  for (const line of vendor.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    if (!/\b(?:CO\.?,?\s*LTD\.?|LIMITED)\b/i.test(line)) continue;
    if (/^(?:QUOTATION|DATE|Company|Customer)\b/i.test(line)) continue;
    if (/\b(?:ENGINEERING|WEBSOFT)\s+SOLUTIONS\b/i.test(line)) continue;
    if (/\*\*(?:Seller|Doc\.|Issue|Address|Tax|Customer)/i.test(line)) continue;
    if (/@/.test(line) || /\d{9,}/.test(line) || line.length > 120) continue;
    if (line.length >= 8) return line.replace(/\s+/g, " ").trim();
  }
  return "";
}

/** หัวใบไทย: ผู้ขายก่อนป้ายชื่อลูกค้า (หลายสาขาในบรรทัดเดียว) */
export function extractQuoteHeaderSeller(markdown: string): string {
  const slice = vendorMarkdownSlice(markdown);
  const hit =
    slice.match(/(?:^|\n)\s*(บริษัท\s+[^\n]+?จำกัด)/)?.[1]
    ?? slice.match(/บริษัท\s+[^\n]+?จำกัด/)?.[1];
  return hit?.replace(/\s+/g, " ").trim() ?? "";
}

function normalizePhoneLabel(raw: string): string {
  const t = raw.trim();
  const dashed = t.match(/(0-\d{3,4}-\d{3,4}|0\d{1,2}-\d{3,4}-\d{4,})/)?.[1];
  if (dashed) return dashed;
  if (/\+66/.test(t)) {
    const rest = t.replace(/^\+66[\s.-]*/, "").replace(/^\(0\)/, "").replace(/[^\d]/g, "");
    const local = `0${rest}`;
    if (local.length >= 9) {
      return `${local.slice(0, 2)}-${local.slice(2, 5)}-${local.slice(5)}`;
    }
  }
  const spaced = t.match(/(0\d{2}-?\d{6,7})/)?.[1];
  if (spaced) return spaced;
  const digits = t.replace(/[^\d]/g, "");
  if (digits.length === 10 && digits.startsWith("0")) {
    return `${digits.slice(0, 2)}-${digits.slice(2, 5)}-${digits.slice(5)}`;
  }
  return digits || t.replace(/[^\d-+]/g, "");
}

function phonesFromLabeledTel(block: string, stopBefore?: RegExp): string[] {
  const slice = stopBefore ? block.split(stopBefore)[0] ?? block : block;
  const found: string[] = [];
  const lines = slice.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.trim();
    if (/^fax\b/i.test(line)) continue;
    const inline = line.match(/^Tel\s*:\s*(.+)/i)?.[1]?.trim();
    if (inline) {
      found.push(normalizePhoneLabel(inline));
      continue;
    }
    if (/^Tel\s*$/i.test(line)) {
      const next = lines[i + 1]?.trim() ?? "";
      if (next && !/^fax\b/i.test(next) && !/^e-?mail\b/i.test(next)) found.push(normalizePhoneLabel(next));
    }
  }
  return unique(found.filter((p) => p.replace(/\D/g, "").length >= 9));
}

export function extractEnglishSellerAddress(markdown: string): string {
  const vendor = englishVendorSlice(markdown);
  const lines = vendor
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const start = lines.findIndex((l) => /\bCO\.?,?\s*LTD\.?\b/i.test(l));
  if (start < 0) return "";
  const block: string[] = [];
  for (let i = start + 1; i < lines.length && i < start + 8; i++) {
    const line = lines[i]!;
    if (/^Tel\b|^Fax\b|^QUOTATION\b|^Date\b|^Ref\b|^No\./i.test(line)) break;
    if (/\d{5}/.test(line) || /(?:Rd|Road|Tower|Floor|Bangkok|Thailand)/i.test(line)) block.push(line);
  }
  return cleanPartyAddress(block.join("\n"));
}

function partyLines(markdown: string): string[] {
  return markdown
    .split(/\r?\n/)
    .map((line) => line.replace(/^#{1,4}\s*/, "").replace(/\|/g, " ").trim())
    .filter(Boolean);
}

function valueAfterLabel(lines: string[], label: string): string {
  const gluedVendor = (VENDOR_PARTY_LABELS as readonly string[]).includes(label);
  const index = lines.findIndex(
    (line) =>
      line === label ||
      line.startsWith(`${label} `) ||
      line.startsWith(`${label}:`) ||
      line.startsWith(`${label}：`) ||
      (gluedVendor && line.startsWith(label) && line.length > label.length),
  );
  if (index < 0) return "";
  const sameLine = lines[index]!.slice(label.length).replace(/^[:：\s]+/, "").trim();
  if (sameLine && sameLine !== "—" && sameLine !== "-" && !PARTY_LABELS.has(sameLine)) return sameLine;
  const next = lines[index + 1]?.trim() ?? "";
  if (!next || next === "—" || next === "-" || PARTY_LABELS.has(next)) return "";
  return next;
}

function vendorPartyBlockStart(markdown: string): number {
  const indexes = VENDOR_PARTY_LABELS.map((label) => markdown.search(new RegExp(label, "i"))).filter((i) => i >= 0);
  return indexes.length > 0 ? Math.min(...indexes) : -1;
}

function taxIdDigits(raw: string): string {
  const dashed = raw.match(/\d-\d{4}-\d{5}-\d{2}-\d/)?.[0];
  if (dashed) return dashed.replace(/\D/g, "");
  const digits = raw.replace(/\D/g, "");
  return digits.length === 13 ? digits : "";
}

function clipVendorPartyName(name: string): string {
  return name.split(/ผู้ติดต่อ/)[0]?.replace(/\s+/g, " ").trim() ?? name.trim();
}

function appendEnglishCompanyLimited(name: string, following: string): string {
  const trimmed = name.replace(/\s+/g, " ").trim();
  if (!trimmed || /\b(?:co\.?,?\s*)?ltd\.?\b/i.test(trimmed)) return trimmed;
  const suffix = following.match(/^\s*(company\s+limited)\b/i)?.[1];
  return suffix ? `${trimmed} ${suffix}` : trimmed;
}

/** ใบออกเอง — ป้ายซัพพลายเออร์/ผู้ขายติดชื่อบนบรรทัดเดียวจาก pdfjs */
function extractGluedSupplierLabelName(markdown: string): string {
  const text = repairThaiQuoteOcr(markdown);
  for (const label of VENDOR_PARTY_LABELS) {
    const idx = text.search(new RegExp(label, "i"));
    if (idx < 0) continue;
    const tail = text.slice(idx + label.length).replace(/^[:：\s]+/, "");
    const match = tail.match(new RegExp(`^([^\\n|]{2,160}?)(?=${COUNTERPARTY_FIELD_STOP.source})`, "i"));
    if (!match?.[1]) continue;
    const raw = match[1].replace(/\s+/g, " ").trim();
    if (raw.length >= 2 && !PARTY_LABELS.has(raw)) {
      return appendEnglishCompanyLimited(clipVendorPartyName(raw), text.slice(idx + label.length + raw.length));
    }
  }
  return "";
}

function stackedVendorName(lines: string[]): string {
  for (const label of VENDOR_PARTY_LABELS) {
    const name = clipVendorPartyName(valueAfterLabel(lines, label));
    if (name.length >= 2) return name;
  }
  return "";
}

/** ใบที่แอปสร้างเองวางป้ายกับค่าคนละบรรทัด ไม่มีโคลอน */
export function extractStackedParty(markdown: string): {
  sellerName: string;
  address: string;
  taxId: string;
  phone: string;
  contact: string;
} {
  const lines = partyLines(markdown);
  const vendorAt = lines.findIndex((line) => VENDOR_PARTY_LABELS.some((label) => line.includes(label)));
  const taxLines = vendorAt >= 0 ? lines.slice(vendorAt) : lines;
  const taxRaw = valueAfterLabel(taxLines, "เลขประจำตัวผู้เสียภาษี");
  return {
    sellerName: stackedVendorName(lines),
    address: valueAfterLabel(vendorAt >= 0 ? taxLines : lines, "ที่อยู่"),
    taxId: taxIdDigits(taxRaw) || taxRaw,
    phone: valueAfterLabel(vendorAt >= 0 ? taxLines : lines, "โทร"),
    contact: contactPersonOnly(valueAfterLabel(vendorAt >= 0 ? taxLines : lines, "ผู้ติดต่อ")),
  };
}

/** ชื่อคู่ค้าจากบรรทัด ผู้ขาย / ซัพพลายเออร์ / Vendor บนใบสั่งซื้อหรือใบเสนอราคา */
export function extractLabeledVendorName(markdown: string): string {
  const stacked = extractStackedParty(markdown).sellerName;
  if (stacked.length >= 2) return stacked;
  const glued = extractGluedSupplierLabelName(markdown);
  if (glued.length >= 2) return glued;
  const patterns = [
    /ผู้ขาย\s*[:：]\s*([^\n|]{3,160})/,
    /ซัพพลายเออร์\s*[:：]\s*([^\n|]{3,160})/,
    /ชื่อผู้ขาย\s*[:：]\s*([^\n|]{3,160})/,
    /ชื่อ\s*(?:บริษัท|หจก\.?)\s*(?:ผู้ขาย|ซัพพลายเออร์)\s*[:：]\s*([^\n|]{3,160})/,
    /Vendor\s*[:：]\s*([^\n|]{3,160})/i,
    /Supplier\s*[:：]\s*([^\n|]{3,160})/i,
  ];
  for (const pattern of patterns) {
    const match = markdown.match(pattern)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
    if (match.length >= 3) return clipVendorPartyName(match);
  }
  if (/ใบสั่งซื้อ|ใบสั่งของ|purchase\s*order/i.test(markdown)) {
    const headings = [...markdown.matchAll(/^#{1,4}\s*((?:บริษัท|หจก\.)\s*.+)$/gim)].map(
      (hit) => hit[1]?.trim() ?? "",
    );
    if (headings.length >= 2) return headings[1] ?? "";
  }
  return "";
}

function enrichVendorBlock(facts: DocumentFacts, markdown: string, vendorName: string): void {
  if (!vendorName) return;
  const start = vendorPartyBlockStart(markdown);
  const slice = start >= 0 ? markdown.slice(start, start + 900) : "";
  if (!slice) return;
  const blockTax = taxIdDigits(slice);
  if (blockTax) facts.sellerTaxId = blockTax;
  const blockPhone =
    slice.match(/(?<!\d)(0\d{2}-?\d{6,7}|0\d{2}-?\d{3}-?\d{4})(?!\d)/)?.[1]
    ?? slice.match(/เบอร์(?:มือถือ|โทร)?\s*[:：]?\s*([0-9-]{9,})/)?.[1]?.replace(/-/g, "")
    ?? "";
  if (blockPhone) facts.sellerPhone = blockPhone;
  const blockAddress =
    slice.match(/\d+\/\d+[^\n|]{0,180}?\d{5}/)?.[0]?.replace(/\s+/g, " ").trim()
    ?? slice.match(/ที่อยู่\s*[:：]\s*([^\n|]{8,180})/)?.[1]?.replace(/\s+/g, " ").trim()
    ?? "";
  if (blockAddress) facts.sellerAddress = blockAddress;
  const contact = contactPersonOnly(slice.match(/ผู้ติดต่อ\s*[:：]\s*([^\n|]{2,60})/)?.[1]?.trim() ?? "");
  if (contact) facts.salesperson = contact;
}

export function peelSku(name: string, sku = ""): { name: string; sku: string } {
  if (sku.trim()) return { name: name.trim(), sku: sku.trim() };
  const match = name.match(/^(.*?)\s*\(([A-Za-z][A-Za-z0-9-]{3,})\)\s*$/);
  if (!match?.[2]) return { name: name.trim(), sku: "" };
  return { name: (match[1] ?? name).trim() || name.trim(), sku: match[2].trim() };
}

/** House number like 23/2, not a calendar token such as 12/2026 or 26/11/2569. */
function isCalendarSlash(token: string): boolean {
  return /^\d{1,2}\/\d{4}$/.test(token) || /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(token);
}

function thaiStreetAddress(markdown: string): string {
  const slice = vendorMarkdownSlice(markdown);
  return (
    slice.match(/\b\d{3,5}\s+ถนน[^\n|]{0,220}?\d{5}/)?.[0]?.replace(/\s+/g, " ").trim() ??
    slice.match(/\b\d{3,5}\s+ถ\.[^\n|]{0,220}?\d{5}/)?.[0]?.replace(/\s+/g, " ").trim() ??
    ""
  );
}

function thaiHouseAddress(markdown: string): string {
  const hits = [...markdown.matchAll(/\d+\/\d+(?:\/\d+)?\s+[^\n|]{0,180}?\d{5}/g)];
  for (const hit of hits) {
    const text = hit[0].replace(/\s+/g, " ").replace(/\s+QUOTATION\b/i, " ").trim();
    const head = text.match(/^(\d+\/\d+(?:\/\d+)?)/)?.[1] ?? "";
    if (isCalendarSlash(head)) continue;
    if (/due\s*date|\*\*/i.test(text)) continue;
    return text;
  }
  return "";
}

/** Seller `Address:` block. Stops at the customer section so the buyer's address is not reused. */
function englishAddressBlock(markdown: string): string {
  const sellerSlice = vendorMarkdownSlice(markdown);
  const street = sellerSlice.match(/Address\s*:\s*\**\s*([^*|\n]{4,80})/i)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
  const area =
    sellerSlice.match(/([A-Za-z][A-Za-z ]{3,48}?)\s+\d{1,2}\/\d{1,2}\/\d{2,4}\s+\*{0,2}\s*Due\s*Date/i)?.[1]?.replace(/\s+/g, " ").trim()
    ?? "";
  const city =
    sellerSlice.match(/Due\s*Date\s*:\s*\**\s*([A-Za-z][^|*]{3,80}?\d{5})/i)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
  if (street && (area || city)) return [street, area, city].filter(Boolean).join("\n");

  const multiline = sellerSlice.match(
    /Address\s*:\s*\**\s*([\s\S]{6,280}?)(?=\n\s*\**\s*(?:Due\s*Date|Tel(?:ephone)?|Phone|Fax|Tax|Email|Attention|Contact)\b|\n\s*\*\*|$)/i,
  );
  if (!multiline?.[1]) return "";
  const lines = multiline[1]
    .split(/\n/)
    .map((line) => line.replace(/\*+/g, " ").replace(/\s+/g, " ").trim())
    .filter((line) => line && !/^due\s*date\b/i.test(line) && !NON_ADDRESS_LINE.test(line));
  if (lines.length > 1) return cleanPartyAddress(lines.join("\n"));
  return cleanPartyAddress(street || lines.join("\n"));
}

const buyerHeading = /(?:\b(?:customer|buyer)(?:\s+address)?|bill\s+to|sold\s+to|(?:ชื่อ|ที่อยู่)?(?:ลูกค้า|ผู้ซื้อ)|ถึง(?:\s*\/\s*TO)?)\s*[:：]|[ซช]ื่?อลูกค้า|^(?:Customer|Buyer|Bill to|ลูกค้า|ผู้ซื้อ)\s*$/im;

function labeledAddress(block: string): string {
  const match = block.match(/(?:ที่อยู่(?:ผู้ขาย|ผู้ซื้อ|ลูกค้า)?|(?:billing\s+)?address)[ \t]*[:：]?[ \t*|]*\r?\n?[ \t]*([^\n|*]+)/i)
    ?? block.match(/bill\s+to\s*[:：]\s*(\d[^\n|*]+)/i);
  if (!match) return "";
  const lines = block.slice(match.index! + match[0].length - match[1].length).split(/\r?\n/, 8);
  const parts: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (
      parts.length > 0 &&
      !/(?<!\d)\d{5}(?!\d)/.test(parts.join(" ")) &&
      /^(?:วันครบกำหนด|Due\s*Date|โทรศัพท์|Telephone|ADDRESS\s*[:：]?$|\d{2}\/\d{2}\/\d{4}$|0\d{1,2}-\d{3,4}-\d{4}$)/i.test(
        trimmed,
      )
    ) {
      continue;
    }
    const part = line.split(/\||\*\*|(?:โทร|แฟกซ์|เลขประจำตัว|อีเมล|\b(?:tel|phone|fax|tax|email|date)\b)/i)[0].trim();
    if (!part || /[:：]/.test(part) || (parts.length && !/(?:แขวง|เขต|ตำบล|อำเภอ|จังหวัด|[ตอจ]\.|กรุงเทพ|ถนน|หมู่|\d{5}|bangkok|thailand|road|district)/i.test(part))) break;
    parts.push(part);
    if (/(?<!\d)\d{5}(?!\d)/.test(part) || part !== line.trim()) break;
  }
  const raw = parts.join("\n");
  return /\d/.test(raw) && /[a-zก-๙]/i.test(raw) ? raw : "";
}

export function readDocumentFacts(
  markdown: string,
  docDate = "",
  supplierName = "",
): { facts: DocumentFacts; payments: DraftPayment[]; termsNote: string; listedSellerOffices: ListedPartyOffice[] } {
  markdown = repairThaiQuoteOcr(markdown);
  const facts: DocumentFacts = { ...EMPTY_FACTS };
  const taxIds = unique(
    [...markdown.matchAll(/\b\d-\d{4}-\d{5}-\d{2}-\d\b|(?<!\d)\d{13}(?!\d)/g)].map((match) =>
      (match[0] ?? "").replace(/\D/g, ""),
    ),
  ).filter((id) => id.length === 13);
  facts.sellerTaxId = taxIds[0] ?? "";
  facts.customerTaxId = taxIds[1] ?? "";

  const vendorSlice = englishVendorSlice(markdown);
  const vendorTel = phonesFromLabeledTel(vendorSlice);
  const buyerBlock = markdown.split(/\nCompany\s*\n/i)[1] ?? "";
  const buyerTel = phonesFromLabeledTel(buyerBlock);
  if (vendorTel.length >= 2) {
    facts.sellerPhone = vendorTel[0] ?? "";
    facts.sellerMobile = vendorTel[1] ?? "";
  } else if (vendorTel.length === 1) {
    facts.sellerPhone = vendorTel[0] ?? "";
  } else {
    const phones = unique(
      [
        ...vendorSlice.matchAll(/(?<!\d)(\+?\d[\d\s()-]{8,}|0\d{2}-?\d{6,7}|0\d{2}-?\d{3}-?\d{4}|0-\d{3,4}-\d{3,4})(?!\d)/g),
      ].map((match) => normalizePhoneLabel(match[1] ?? "")),
    ).filter((p) => p.replace(/\D/g, "").length >= 9)
      .filter((p) => !taxIds.some((id) => id.startsWith(p.replace(/\D/g, "")) || p.replace(/\D/g, "").startsWith(id)));
    facts.sellerPhone = phones[0] ?? "";
    facts.sellerMobile = phones[1] ?? "";
  }
  facts.customerPhone = buyerTel[0] ?? "";

  const mobileLabel = markdown.match(/เบอร์มือถือ\s*([0-9-]{9,})/)?.[1]?.replace(/-/g, "") ?? "";
  if (mobileLabel && mobileLabel !== facts.sellerPhone && mobileLabel !== facts.sellerMobile) {
    facts.sellerMobile = facts.sellerMobile || mobileLabel;
  }
  if (!facts.sellerMobile) {
    const preparedTail = markdown.match(/เสนอราคาโดย(?:\s*\/\s*Prepa[ir]+ed\s*By)?[\s\S]{0,360}/i)?.[0] ?? "";
    const repMobile = preparedTail.match(/(?<!\d)(0[689]\d-\d{3}-\d{4}|0[689]\d{8})(?!\d)/)?.[1] ?? "";
    if (repMobile && repMobile !== facts.sellerPhone) facts.sellerMobile = repMobile;
  }

  const vendorEmails = unique(
    [...vendorSlice.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)].map((match) => match[0] ?? ""),
  );
  const allEmails = unique([...markdown.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)].map((m) => m[0] ?? ""));
  facts.customerEmail = buyerBlock.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] ?? "";
  facts.sellerEmail =
    vendorEmails[0] ??
    allEmails.find((e) => e !== facts.customerEmail && !/^support\.ab9@/i.test(e)) ??
    allEmails[0] ??
    markdown.match(/Email\s*:\s*([A-Z0-9._%+-]+)@?gmail\.com/i)?.[0]?.replace(/Email\s*:\s*/i, "").replace(/([^@])gmail\.com/i, "$1@gmail.com") ??
    "";

  facts.sellerWebsite =
    markdown.match(/https?:\/\/[^\s)\]]+/i)?.[0]?.replace(/[),.]+$/, "") ??
    markdown.match(/\bwww\.[A-Za-z0-9.-]+\.[A-Za-z]{2,}/)?.[0] ??
    "";

  const validity = markdown.match(/ยืนราคา\s*(\d+\s*วัน)/) ?? markdown.match(/ยืนราคา:[^()\n]{0,80}\((\d+\s*วัน)\)/);
  facts.validityText = validity?.[1]?.replace(/\s+/g, " ") ?? "";

  const wht = markdown.match(/WHT Amount\s*\**\s*([\d,]+\.\d{2})/i)?.[1];
  const payable = markdown.match(/Payment Amount\s*\**\s*([\d,]+\.\d{2})/i)?.[1];
  facts.whtAmount = wht ? cleanMoney(wht) : "";
  facts.paymentAmount = payable ? cleanMoney(payable) : "";

  const dates = unique([...markdown.matchAll(/\b(\d{2}\/\d{2}\/\d{4})\b/g)].map((match) => toIsoDate(match[1] ?? ""))).filter(Boolean);
  const due = dates.find((date) => date !== docDate);
  facts.dueDate = due || thaiLongDate(markdown.match(/กำหนดยืนราคา:\s*(\d{1,2}\s+[ก-๙]+\s+\d{4})/)?.[1] ?? "");

  const desk = markdown.match(/ฝ่ายบริการลูกค้า\s*\d+/)?.[0]?.trim();
  facts.salesperson = extractSalespersonFromMarkdown(markdown);
  facts.preparedBy = desk || "";
  facts.approvedBy = desk || "";
  if (docDate && facts.preparedBy) {
    facts.preparedAt = docDate;
    facts.approvedAt = docDate;
  }

  const vendorName = extractLabeledVendorName(markdown);
  if (vendorName) enrichVendorBlock(facts, markdown, vendorName);
  const stacked = extractStackedParty(markdown);
  if (stacked.taxId.replace(/\D/g, "").length === 13) facts.sellerTaxId = stacked.taxId.replace(/\D/g, "");
  if (stacked.phone) facts.sellerPhone = stacked.phone;
  if (stacked.contact) facts.salesperson = normalizeThaiPersonOcr(stacked.contact);
  const issuedPo = /ใบสั่งซื้อ|ใบสั่งของ|purchase\s*order/i.test(markdown);
  if (issuedPo && taxIds[0] && facts.sellerTaxId && facts.sellerTaxId !== taxIds[0]) {
    facts.customerTaxId = taxIds[0];
  } else if (issuedPo && taxIds[0] && facts.sellerTaxId === taxIds[0] && taxIds[1]) {
    facts.sellerTaxId = taxIds[1];
    facts.customerTaxId = taxIds[0];
  }

  const labeledCustomer =
    markdown.match(/ช[ืิุ]?่?อลูกค้า\s*\/?\s*Name\s*([\s\S]{0,200}?จำกัด)/i)?.[1]
    ?? markdown.match(/[ซช]ื่?อลูกค้าา?\s*:?\s*([\s\S]{0,240}?จำกัด(?:\s*\([^)\n]{0,24}\))?)/)?.[1];
  const afterCustomer = markdown.split(/ลูกค้า|Customer\s*:|ถึง(?:\s*\/\s*TO)?\s*[:：]/i).slice(1).join("\n");
  const customerEnglish = markdown.match(/Customer\s*:\s*\**\s*([^*\n]{3,80})/i)?.[1]?.replace(/\s+/g, " ").trim();
  const customerAfterCustomerLabel =
    markdown.match(/(?:CUSTOMER\s*\n?\s*)?(คุณ[\u0E00-\u0E7F]+)(?=Quote\s*Number|Quote\s*Date|PQT)/i)?.[1]?.trim() ?? "";
  const customerAfterNameLabel = (() => {
    const hit = markdown.match(/Name\s*(บริษัท.{4,120}?)(?=กำหนด|Due\s*Date|Payment\s*Term|ที่อยู่|Address)/i)?.[1];
    if (!hit) {
      return markdown.match(/Name\s*(บริษัท[^/\n]{4,120}?จ[ำํ\u0E34]?ากัด)/i)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
    }
    return normalizeThaiCompanySuffix(hit.replace(/\s+/g, " ").trim());
  })();
  const customerThai = afterCustomer.match(/บริษัท\s+[^\n|]{4,80}?จำกัด/)?.[0]?.replace(/\s+/g, " ").trim();
  const customerRaw = (
    labeledCustomer
    || customerAfterCustomerLabel
    || customerAfterNameLabel
    || customerThai
    || customerEnglish
    || ""
  )
    .replace(/วันที่เสนอราคา:\s*\d{1,2}\s+[ก-๙]+\s+\d{4}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const customerSplit = splitCatalogPartyNameAndBranch(customerRaw);
  facts.customerName = customerSplit.name
    || (/^คุณ/.test(customerRaw) ? normalizeThaiPersonOcr(customerRaw) : "");

  const boundary = markdown.search(buyerHeading);
  const vendorMd = vendorMarkdownSlice(boundary < 0 ? markdown : markdown.slice(0, boundary));
  const buyerMd = boundary < 0 ? buyerBlock : markdown.slice(boundary);
  const sellerEnAddr = extractEnglishSellerAddress(vendorMd);
  const sellerThaiAddress = thaiHouseAddress(vendorMd);
  const sellerLabel = labeledAddress(vendorMd);
  const sellerEnglish = englishAddressBlock(vendorMd);
  const sellerStreet = thaiStreetAddress(vendorMd);
  if (boundary >= 0) facts.sellerAddress = "";
  const parsedBranch = parseBranchFromText(vendorMd);
  facts.sellerBranch = parsedBranch.branch;
  facts.sellerBranchCode = parsedBranch.branchCode;
  facts.sellerBranchExtra = parsedBranch.extra;
  const buyerBranch = parseBranchFromText(buyerMd);
  facts.customerBranch = buyerBranch.branch || customerSplit.branch;
  facts.customerBranchCode = buyerBranch.branchCode || customerSplit.branchCode;
  const hqAddress = vendorMd.match(/สำนักงานใหญ่\s+([^\n]+?\d{5})/)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
  if (sellerLabel && !sellerEnglish.includes("\n")) facts.sellerAddress = sellerLabel;
  else if (sellerEnAddr) facts.sellerAddress = sellerEnAddr;
  else if (sellerEnglish) facts.sellerAddress = sellerEnglish;
  else if (hqAddress) facts.sellerAddress = hqAddress;
  else if (sellerStreet) facts.sellerAddress = sellerStreet;
  else if (sellerThaiAddress) facts.sellerAddress = sellerThaiAddress;
  else if (stacked.address && vendorMd.includes(stacked.address)) facts.sellerAddress = stacked.address;
  if (facts.sellerAddress !== sellerLabel) facts.sellerAddress = cleanPartyAddress(facts.sellerAddress);
  facts.customerAddress =
    labeledAddress(buyerMd) ||
    thaiHouseAddress(buyerMd) ||
    thaiStreetAddress(buyerMd) ||
    buyerMd.match(/ที่อยู่\s*(\d[^\n]{8,180}?\d{5})/)?.[1]?.replace(/\s+/g, " ").trim() ||
    "";
  if (!facts.customerPhone) {
    const buyerPhone = buyerMd.match(/โทรศัพท์\s*([0-9][0-9\-\s\/]{8,40})/)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
    if (buyerPhone && buyerPhone !== facts.sellerMobile && buyerPhone !== facts.sellerPhone) {
      facts.customerPhone = buyerPhone;
    }
  }
  const project = markdown.match(/ชื่อ(?:โปรเจกต์|โครงการ):\s*([^\n]+)/)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
  if (project && !facts.referenceNo) facts.referenceNo = project.slice(0, 80);
  const paymentTerms = markdown.match(/เงื่อนไขชำระเงิน:\s*(.+?)(?=\s*(?:ระยะเวลาจัดส่ง|ผู้ติดต่อ|ชื่อ(?:โปรเจกต์|โครงการ)|รหัสสินค้า)|$)/)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
  const delivery = markdown.match(/ระยะเวลาจัดส่ง:\s*(.+?)(?=\s*(?:ผู้ติดต่อ|ชื่อ(?:โปรเจกต์|โครงการ)|รหัสสินค้า)|$)/)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
  facts.salesperson = contactPersonOnly(stripSalesDepartmentLabel(facts.salesperson));
  const termsNote = [paymentTerms && `ชำระเงิน: ${paymentTerms}`, delivery && `จัดส่ง: ${delivery}`].filter(Boolean).join(" · ");

  const bankDetailsLine = markdown.match(/Bank Details:\s*([^\n]+)/i)?.[1]?.trim() ?? "";
  const bankAliases: [RegExp, string][] = [
    [/Siam Commercial/i, "SCB"],
    [/Kasikorn|กสิกร/i, "KBANK"],
    [/Krung Thai|กรุงไทย/i, "KTB"],
    [/Bangkok Bank|ธนาคารกรุงเทพ/i, "BBL"],
    [/TMB|Thanachart|ทหารไทย/i, "TTB"],
    [/Krungsri|กรุงศรี/i, "BAY"],
  ];
  const resolveBankCode = (text: string): string => {
    for (const [pattern, code] of bankAliases) {
      if (pattern.test(text)) return code;
    }
    return (
      [...text.matchAll(/\b(SCB|KBANK|KTB|BBL|TTB|BAY|GSB|BAAC|UOB|CIMB)\b/gi)].map((m) => (m[1] ?? "").toUpperCase())[0] ??
      ""
    );
  };
  const bankName = resolveBankCode(bankDetailsLine || markdown);
  const accountPatterns = [
    /Saving\s+Account\s*#\s*([\d-]{6,})/gi,
    /(?:เลขที่บัญชี|เลขบัญชี|เล[ขย]บัญช[ิี]|Account\s*(?:No\.?|#)?\s*[:：]?)\s*([\d-]{6,})/gi,
    /Saving\s+([\d-]{6,})/gi,
  ];
  const accounts: string[] = [];
  for (const pattern of accountPatterns) {
    for (const match of markdown.matchAll(pattern)) {
      const no = match[1]?.trim() ?? "";
      if (no) accounts.push(no);
    }
  }
  const accountNumbers = unique(accounts);
  const accountType = /current|กระแส/i.test(bankDetailsLine)
    ? "กระแสรายวัน"
    : /saving|ออมทรัพย์/i.test(bankDetailsLine)
      ? "ออมทรัพย์"
      : "ออมทรัพย์";
  const payments: DraftPayment[] = accountNumbers.map((accountNumber, index) => ({
    rowId: `pay-${index + 1}`,
    bankName,
    accountType,
    accountNumber,
    accountName: supplierName,
  }));

  const listedSellerOffices = parseListedVendorOffices(vendorMd).map((office) => ({
    ...office,
    address: cleanPartyAddress(office.address),
  }));

  return { facts, payments, termsNote, listedSellerOffices };
}

const FACT_KEYS = [
  "sellerAddress",
  "sellerBranch",
  "sellerBranchCode",
  "sellerBranchExtra",
  "sellerTaxId",
  "sellerPhone",
  "sellerMobile",
  "sellerEmail",
  "sellerWebsite",
  "salesperson",
  "customerName",
  "customerBranch",
  "customerBranchCode",
  "customerAddress",
  "customerTaxId",
  "customerPhone",
  "customerEmail",
  "referenceNo",
  "validityText",
  "dueDate",
  "whtAmount",
  "paymentAmount",
  "preparedBy",
  "preparedAt",
  "approvedBy",
  "approvedAt",
  "receivedBy",
  "receivedAt",
] as const;

export function presentDocumentFields(
  facts: Partial<DocumentFacts>,
  payments: DraftPayment[] = [],
): Partial<DocumentFacts> & { payments?: DraftPayment[] } {
  const present: Partial<DocumentFacts> & { payments?: DraftPayment[] } = {};
  for (const key of FACT_KEYS) {
    const value = facts[key];
    if (value?.trim()) present[key] = value;
  }
  if (payments.length > 0) present.payments = payments;
  return present;
}
