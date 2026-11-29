import { normalizeFlexibleDate } from "@/lib/dates";
import { contactPersonOnly } from "@/lib/parties/seller-from-draft";
import type { DraftPayment } from "@/types/procurement";

export interface DocumentFacts {
  sellerAddress: string;
  sellerTaxId: string;
  sellerPhone: string;
  sellerMobile: string;
  sellerEmail: string;
  sellerWebsite: string;
  salesperson: string;
  customerName: string;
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
  sellerTaxId: "",
  sellerPhone: "",
  sellerMobile: "",
  sellerEmail: "",
  sellerWebsite: "",
  salesperson: "",
  customerName: "",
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

export function splitProductSpec(name: string): { name: string; spec: string } {
  const match = name.match(/^(.+?)\s+((?:SS\d|SUS\d|Dia\d).+)$/i);
  if (!match?.[1] || !match[2]) return { name: name.trim(), spec: "" };
  return { name: match[1].trim(), spec: match[2].trim() };
}

const PARTY_LABELS = new Set([
  "ผู้ขาย",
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
function vendorMarkdownSlice(markdown: string): string {
  const beforeBuyer = markdown.split(/\n\s*(?:ถึง|TO)\s*(?:\/\s*TO)?\s*[:：]/i)[0] ?? markdown;
  return beforeBuyer.split(/\bCustomer\s*:/i)[0] ?? beforeBuyer;
}

function partyLines(markdown: string): string[] {
  return markdown
    .split(/\r?\n/)
    .map((line) => line.replace(/^#{1,4}\s*/, "").replace(/\|/g, " ").trim())
    .filter(Boolean);
}

function valueAfterLabel(lines: string[], label: string): string {
  const index = lines.findIndex((line) => line === label || line.startsWith(`${label} `) || line.startsWith(`${label}:`) || line.startsWith(`${label}：`));
  if (index < 0) return "";
  const sameLine = lines[index]!.replace(label, "").replace(/^[:：\s]+/, "").trim();
  if (sameLine && sameLine !== "—" && sameLine !== "-" && !PARTY_LABELS.has(sameLine)) return sameLine;
  const next = lines[index + 1]?.trim() ?? "";
  if (!next || next === "—" || next === "-" || PARTY_LABELS.has(next)) return "";
  return next;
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
  const taxRaw = valueAfterLabel(lines, "เลขประจำตัวผู้เสียภาษี");
  return {
    sellerName: valueAfterLabel(lines, "ผู้ขาย"),
    address: valueAfterLabel(lines, "ที่อยู่"),
    taxId: taxRaw.replace(/\D/g, "").length === 13 ? taxRaw.replace(/\D/g, "") : taxRaw,
    phone: valueAfterLabel(lines, "โทร"),
    contact: valueAfterLabel(lines, "ผู้ติดต่อ"),
  };
}

/** ชื่อคู่ค้าจากบรรทัด ผู้ขาย / Vendor บนใบสั่งซื้อหรือใบเสนอราคา */
export function extractLabeledVendorName(markdown: string): string {
  const stacked = extractStackedParty(markdown).sellerName;
  if (stacked.length >= 2) return stacked;
  const patterns = [
    /ผู้ขาย\s*[:：]\s*([^\n|]{3,160})/,
    /ชื่อผู้ขาย\s*[:：]\s*([^\n|]{3,160})/,
    /ชื่อ\s*(?:บริษัท|หจก\.?)\s*ผู้ขาย\s*[:：]\s*([^\n|]{3,160})/,
    /Vendor\s*[:：]\s*([^\n|]{3,160})/i,
    /Supplier\s*[:：]\s*([^\n|]{3,160})/i,
  ];
  for (const pattern of patterns) {
    const match = markdown.match(pattern)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
    if (match.length >= 3) return match;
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
  const start = markdown.search(/ผู้ขาย/i);
  const slice = start >= 0 ? markdown.slice(start, start + 900) : "";
  if (!slice) return;
  const blockTax = slice.match(/(?<!\d)(\d{13})(?!\d)/)?.[1] ?? "";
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
  const contact = slice.match(/ผู้ติดต่อ\s*[:：]\s*([^\n|]{2,60})/)?.[1]?.trim() ?? "";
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

export function readDocumentFacts(
  markdown: string,
  docDate = "",
  supplierName = "",
): { facts: DocumentFacts; payments: DraftPayment[]; termsNote: string } {
  const facts: DocumentFacts = { ...EMPTY_FACTS };
  const taxIds = unique([...markdown.matchAll(/(?<!\d)(\d{13})(?!\d)/g)].map((match) => match[1] ?? ""));
  facts.sellerTaxId = taxIds[0] ?? "";
  facts.customerTaxId = taxIds[1] ?? "";

  const phones = unique(
    [...markdown.matchAll(/(?<!\d)(0\d{2}-?\d{6,7}|0\d{2}-?\d{3}-?\d{4})(?!\d)/g)].map((match) => match[1] ?? ""),
  );
  const mobileLabel = markdown.match(/เบอร์มือถือ\s*([0-9-]{9,})/)?.[1]?.replace(/-/g, "") ?? "";
  facts.sellerPhone = phones[0] ?? "";
  if (mobileLabel && mobileLabel !== facts.sellerPhone) facts.sellerMobile = mobileLabel;

  const emails = unique([...markdown.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)].map((match) => match[0] ?? ""));
  facts.sellerEmail = emails[0] ?? "";

  facts.sellerWebsite = markdown.match(/https?:\/\/[^\s)\]]+/i)?.[0]?.replace(/[),.]+$/, "") ?? "";

  const validity = markdown.match(/ยืนราคา\s*(\d+\s*วัน)/) ?? markdown.match(/ยืนราคา:[^()\n]{0,80}\((\d+\s*วัน)\)/);
  facts.validityText = validity?.[1]?.replace(/\s+/g, " ") ?? "";

  const wht = markdown.match(/WHT Amount\s*\**\s*([\d,]+\.\d{2})/i)?.[1];
  const payable = markdown.match(/Payment Amount\s*\**\s*([\d,]+\.\d{2})/i)?.[1];
  facts.whtAmount = wht ? cleanMoney(wht) : "";
  facts.paymentAmount = payable ? cleanMoney(payable) : "";

  const dates = unique([...markdown.matchAll(/\b(\d{2}\/\d{2}\/\d{4})\b/g)].map((match) => toIsoDate(match[1] ?? ""))).filter(Boolean);
  const due = dates.find((date) => date !== docDate);
  facts.dueDate = due || thaiLongDate(markdown.match(/กำหนดยืนราคา:\s*(\d{1,2}\s+[ก-๙]+\s+\d{4})/)?.[1] ?? "");

  const salesperson = markdown.match(/Q[A-Z]?\d{6,}\s+([ก-๙][^\n|]{1,40})/)?.[1]?.trim();
  const contact = markdown.match(/ติดต่อกลับ\s+([ก-๙A-Za-z.]{2,}\s*[ก-๙A-Za-z.]*)/)?.[1]?.trim();
  const desk = markdown.match(/ฝ่ายบริการลูกค้า\s*\d+/)?.[0]?.trim();
  const signer = markdown.match(/\(\s*((?:นาย|นางสาว|นาง|Mr\.|Ms\.)[^)]{2,80})\)/)?.[1]?.replace(/\s+/g, " ").trim();
  facts.salesperson = salesperson || contact || signer || "";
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
  if (stacked.contact) facts.salesperson = stacked.contact;

  const labeledCustomer = markdown.match(/ชื่อลูกค้า:\s*([\s\S]{0,240}?จำกัด(?:\s*\([^)\n]{0,24}\))?)/)?.[1];
  const afterCustomer = markdown.split(/ลูกค้า|Customer\s*:/i).slice(1).join("\n");
  const customerEnglish = markdown.match(/Customer\s*:\s*\**\s*([^*\n]{3,80})/i)?.[1]?.replace(/\s+/g, " ").trim();
  const customerThai = afterCustomer.match(/บริษัท\s+[^\n|]{4,80}?จำา?กัด/)?.[0]?.replace(/\s+/g, " ").trim();
  facts.customerName = (labeledCustomer || customerThai || customerEnglish || "")
    .replace(/วันที่เสนอราคา:\s*\d{1,2}\s+[ก-๙]+\s+\d{4}/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const vendorMd = vendorMarkdownSlice(markdown);
  const sellerThaiAddress = thaiHouseAddress(vendorMd);
  const customerThaiAddress = (
    markdown.match(/ที่อยู่:\s*((?:\d+\s+)?เขต[^\n]{0,48})/)?.[1]
    ?? markdown.match(/\d+\/\d+\s+ถนน[^\n|]{0,120}?\d{5}/)?.[0]
  )?.replace(/\s+/g, " ").trim();
  const sellerEnglish = englishAddressBlock(vendorMd);
  if (sellerEnglish) facts.sellerAddress = sellerEnglish;
  else if (sellerThaiAddress) facts.sellerAddress = sellerThaiAddress;
  else if (stacked.address) facts.sellerAddress = stacked.address;
  facts.sellerAddress = cleanPartyAddress(facts.sellerAddress);
  facts.customerAddress = cleanPartyAddress(customerThaiAddress || "");
  const project = markdown.match(/ชื่อโครงการ:\s*([^\n]+)/)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
  if (project && !facts.referenceNo) facts.referenceNo = project.slice(0, 80);
  const paymentTerms = markdown.match(/เงื่อนไขชำระเงิน:\s*(.+?)(?=\s*(?:ระยะเวลาจัดส่ง|ผู้ติดต่อ|ชื่อโครงการ|รหัสสินค้า)|$)/)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
  const delivery = markdown.match(/ระยะเวลาจัดส่ง:\s*(.+?)(?=\s*(?:ผู้ติดต่อ|ชื่อโครงการ|รหัสสินค้า)|$)/)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
  facts.salesperson = contactPersonOnly(facts.salesperson);
  const termsNote = [paymentTerms && `ชำระเงิน: ${paymentTerms}`, delivery && `จัดส่ง: ${delivery}`].filter(Boolean).join(" · ");

  const banks = unique([...markdown.matchAll(/\b(SCB|KBANK|KTB|BBL|TTB|BAY|GSB|BAAC|UOB|CIMB)\b/gi)].map((match) => (match[1] ?? "").toUpperCase()));
  const accounts = unique([...markdown.matchAll(/Saving\s+([\d-]{6,})/gi)].map((match) => match[1] ?? ""));
  const payments: DraftPayment[] = accounts.map((accountNumber, index) => ({
    rowId: `pay-${index + 1}`,
    bankName: banks[index] ?? "",
    accountType: "ออมทรัพย์",
    accountNumber,
    accountName: supplierName,
  }));

  return { facts, payments, termsNote };
}

const FACT_KEYS = [
  "sellerAddress",
  "sellerTaxId",
  "sellerPhone",
  "sellerMobile",
  "sellerEmail",
  "sellerWebsite",
  "salesperson",
  "customerName",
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
