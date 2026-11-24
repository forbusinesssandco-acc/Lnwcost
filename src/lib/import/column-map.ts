import {
  BANK_HEADERS,
  LINE_HEADERS,
  QUOTE_HEADERS,
  SUPPLIER_HEADERS,
} from "@/constants/sheets";

export type MapSection = "suppliers" | "quotes_and_bills" | "line_items" | "bank_accounts";

/** Fields the user can map. App-owned ids, timestamps, and computed cells stay out. */
const SKIP = new Set([
  "doc_id",
  "created_by",
  "supplier_id",
  "item_row_id",
  "account_row_id",
  "created_at",
  "updated_at",
  "content_hash",
  "match_key",
  "source",
  "totals_match",
  "subtotal_pre_vat",
  "vat_amount",
  "calculated_total",
  "effective_qty",
  "standard_qty",
  "standard_unit",
  "discount_share",
  "amount_pre_vat",
  "effective_unit_price",
  "is_free_gift",
]);

function pick(headers: readonly string[]): string[] {
  return headers.filter((header) => !SKIP.has(header));
}

export const MAPPABLE_BY_SECTION: Record<MapSection, readonly string[]> = {
  suppliers: pick(SUPPLIER_HEADERS),
  quotes_and_bills: pick(QUOTE_HEADERS),
  line_items: pick(LINE_HEADERS),
  bank_accounts: pick(BANK_HEADERS),
};

export const ALL_MAPPABLE_FIELDS: readonly string[] = [
  ...MAPPABLE_BY_SECTION.suppliers,
  ...MAPPABLE_BY_SECTION.quotes_and_bills,
  ...MAPPABLE_BY_SECTION.line_items,
  ...MAPPABLE_BY_SECTION.bank_accounts,
].filter((field, index, all) => all.indexOf(field) === index);

export type MapConfidence = "sure" | "unsure" | "none";

export interface ColumnPair {
  sourceHeader: string;
  sourceIndex: number;
  field: string | null;
  section: MapSection | null;
  confidence: MapConfidence;
}

export interface HeaderPage {
  id: string;
  title: string;
  headers: string[];
}

export interface HeaderGroup {
  id: string;
  headers: string[];
  pages: HeaderPage[];
  pairs: ColumnPair[];
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_\-./\\]+/g, "");
}

/** Thai/English aliases that map to exactly one app field without AI. */
const ALIASES: Record<string, string> = {
  suppliername: "supplier_name",
  supplier: "supplier_name",
  ผู้ขาย: "supplier_name",
  ชื่อผู้ขาย: "supplier_name",
  ชื่อร้าน: "supplier_name",
  ร้านค้า: "supplier_name",
  บริษัท: "supplier_name",
  vendor: "supplier_name",
  vendorname: "supplier_name",
  taxid: "tax_id",
  เลขผู้เสียภาษี: "tax_id",
  เลขประจำตัวผู้เสียภาษี: "tax_id",
  sellertaxid: "seller_tax_id",
  เลขภาษีผู้ขาย: "seller_tax_id",
  address: "address",
  ที่อยู่: "address",
  selleraddress: "seller_address",
  ที่อยู่ผู้ขาย: "seller_address",
  phone: "phone",
  โทร: "phone",
  เบอร์โทร: "phone",
  sellerphone: "seller_phone",
  sellermobile: "seller_mobile",
  มือถือ: "seller_mobile",
  email: "email",
  selleremail: "seller_email",
  website: "website",
  sellerwebsite: "seller_website",
  note: "note",
  หมายเหตุ: "note",
  docnumber: "doc_number",
  documentnumber: "doc_number",
  invoiceno: "doc_number",
  quoteno: "doc_number",
  เลขที่: "doc_number",
  เลขที่ใบ: "doc_number",
  เลขที่เอกสาร: "doc_number",
  เลขที่ใบเสนอราคา: "doc_number",
  เลขที่ใบแจ้งหนี้: "doc_number",
  docdate: "doc_date",
  date: "doc_date",
  วันที่: "doc_date",
  วันที่เอกสาร: "doc_date",
  doctype: "doc_type",
  ประเภทเอกสาร: "doc_type",
  currency: "currency",
  สกุลเงิน: "currency",
  vatmode: "vat_mode",
  vat: "vat_mode",
  ภาษี: "vat_mode",
  billdiscount: "bill_discount",
  ส่วนลด: "bill_discount",
  ส่วนลดท้ายบิล: "bill_discount",
  statedtotal: "stated_total",
  total: "stated_total",
  ยอดรวม: "stated_total",
  รวมทั้งสิ้น: "stated_total",
  grandtotal: "stated_total",
  salesperson: "salesperson",
  พนักงานขาย: "salesperson",
  customername: "customer_name",
  ลูกค้า: "customer_name",
  ชื่อลูกค้า: "customer_name",
  customeraddress: "customer_address",
  ที่อยู่ลูกค้า: "customer_address",
  customertaxid: "customer_tax_id",
  customerphone: "customer_phone",
  customeremail: "customer_email",
  referenceno: "reference_no",
  อ้างอิง: "reference_no",
  validitytext: "validity_text",
  ยืนราคา: "validity_text",
  duedate: "due_date",
  ครบกำหนด: "due_date",
  whtamount: "wht_amount",
  หักณที่จ่าย: "wht_amount",
  paymentamount: "payment_amount",
  preparedby: "prepared_by",
  จัดทำโดย: "prepared_by",
  preparedat: "prepared_at",
  approvedby: "approved_by",
  อนุมัติโดย: "approved_by",
  approvedat: "approved_at",
  receivedby: "received_by",
  รับโดย: "received_by",
  receivedat: "received_at",
  itemname: "item_name",
  ชื่อสินค้า: "item_name",
  สินค้า: "item_name",
  รายการ: "item_name",
  รายละเอียด: "item_name",
  description: "item_name",
  name: "item_name",
  item: "item_name",
  lineno: "line_no",
  ลำดับ: "line_no",
  no: "line_no",
  originalqty: "original_qty",
  qty: "original_qty",
  quantity: "original_qty",
  จำนวน: "original_qty",
  originalunit: "original_unit",
  unit: "original_unit",
  หน่วย: "original_unit",
  freeqty: "free_qty",
  แถม: "free_qty",
  ของแถม: "free_qty",
  lineamount: "line_amount",
  amount: "line_amount",
  จำนวนเงิน: "line_amount",
  ยอด: "line_amount",
  sku: "sku",
  รหัสสินค้า: "sku",
  spec: "spec",
  สเปก: "spec",
  รายละเอียดสินค้า: "spec",
  printedunitprice: "printed_unit_price",
  unitprice: "printed_unit_price",
  price: "printed_unit_price",
  ราคา: "printed_unit_price",
  ราคาต่อหน่วย: "printed_unit_price",
  linediscount: "line_discount",
  ส่วนลดรายการ: "line_discount",
  vatrate: "vat_rate",
  อัตราภาษี: "vat_rate",
  bankname: "bank_name",
  ธนาคาร: "bank_name",
  accounttype: "account_type",
  ประเภทบัญชี: "account_type",
  accountnumber: "account_number",
  เลขบัญชี: "account_number",
  หมายเลขบัญชี: "account_number",
  accountname: "account_name",
  ชื่อบัญชี: "account_name",
};

const FIELD_SECTION = new Map<string, MapSection>();
for (const [section, fields] of Object.entries(MAPPABLE_BY_SECTION) as [MapSection, readonly string[]][]) {
  for (const field of fields) {
    if (!FIELD_SECTION.has(field)) FIELD_SECTION.set(field, section);
  }
}

export function sectionOfField(field: string): MapSection | null {
  return FIELD_SECTION.get(field) ?? null;
}

export function resolveAlias(header: string): string | null {
  const key = normalizeHeader(header);
  if (!key) return null;
  const direct = ALIASES[key];
  if (direct && ALL_MAPPABLE_FIELDS.includes(direct)) return direct;
  const underscored = key.replace(/[^a-z0-9ก-๙]/g, "");
  if (ALL_MAPPABLE_FIELDS.includes(underscored)) return underscored;
  if (ALIASES[underscored] && ALL_MAPPABLE_FIELDS.includes(ALIASES[underscored])) return ALIASES[underscored];
  return null;
}

export function headersFingerprint(headers: string[]): string {
  return headers.map((header) => normalizeHeader(header)).join("\u001f");
}

export function pairHeaders(headers: string[]): ColumnPair[] {
  const used = new Set<string>();
  return headers.map((sourceHeader, sourceIndex) => {
    const alias = resolveAlias(sourceHeader);
    if (alias && !used.has(alias)) {
      used.add(alias);
      return {
        sourceHeader,
        sourceIndex,
        field: alias,
        section: sectionOfField(alias),
        confidence: "sure",
      };
    }
    return {
      sourceHeader,
      sourceIndex,
      field: null,
      section: null,
      confidence: sourceHeader.trim() ? "unsure" : "none",
    };
  });
}

export function applySuggestedPairs(
  pairs: ColumnPair[],
  suggestions: { sourceIndex: number; field: string | null }[],
): ColumnPair[] {
  const used = new Set(pairs.filter((pair) => pair.field && pair.confidence === "sure").map((pair) => pair.field!));
  const byIndex = new Map(suggestions.map((item) => [item.sourceIndex, item.field]));
  return pairs.map((pair) => {
    if (pair.confidence === "sure" && pair.field) return pair;
    const suggested = byIndex.get(pair.sourceIndex);
    if (!suggested || used.has(suggested) || !ALL_MAPPABLE_FIELDS.includes(suggested)) {
      return { ...pair, field: null, section: null, confidence: pair.sourceHeader.trim() ? "unsure" : "none" };
    }
    used.add(suggested);
    return {
      ...pair,
      field: suggested,
      section: sectionOfField(suggested),
      confidence: "unsure",
    };
  });
}

export function groupHeaderPages(pages: HeaderPage[]): HeaderGroup[] {
  const groups = new Map<string, HeaderGroup>();
  for (const page of pages) {
    const fingerprint = headersFingerprint(page.headers);
    const existing = groups.get(fingerprint);
    if (existing) {
      existing.pages.push(page);
      continue;
    }
    groups.set(fingerprint, {
      id: `group-${groups.size + 1}`,
      headers: [...page.headers],
      pages: [page],
      pairs: pairHeaders(page.headers),
    });
  }
  return [...groups.values()];
}

export function mappingReady(pairs: ColumnPair[]): boolean {
  return pairs.some((pair) => pair.field === "supplier_name" || pair.field === "doc_number");
}

export function mappedFieldIndexes(pairs: ColumnPair[]): { field: string; sourceIndex: number; section: MapSection }[] {
  return pairs
    .filter((pair): pair is ColumnPair & { field: string; section: MapSection } => Boolean(pair.field && pair.section))
    .map((pair) => ({ field: pair.field, sourceIndex: pair.sourceIndex, section: pair.section }));
}
