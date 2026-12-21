import { PROJECT_COST_HEADERS } from "@/constants/projects";
import { normalizeFlexibleDate } from "@/lib/dates";
import { Decimal, money, tryDec } from "@/lib/money";
import { formatBaht } from "@/utils/format";
import type { PricingResult } from "@/lib/pricing-engine";
import type { DraftDocument } from "@/types/procurement";
import { sheetDataRowOffset } from "@/lib/sheets/sheet-header-rows";

const VAT_RATE = new Decimal("0.07");

function markupRateFromPct(markupPct: number): Decimal {
  if (!Number.isFinite(markupPct)) return new Decimal(0);
  return new Decimal(markupPct).div(100);
}

function markupFactorFromPct(markupPct: number): Decimal {
  return new Decimal(1).plus(markupRateFromPct(markupPct));
}

type ProjectLineAmounts = {
  vatPerUnit: Decimal;
  lineVat: Decimal;
  subtotalEx: Decimal;
  paid: Decimal;
  withMarkup: Decimal;
  markupOnly: Decimal;
};

/** สูตรแถวเดียวกับชีต — % บวกเพิ่มมาจากค่าที่กำหนด (ไม่ hardcode) */
function computeProjectLineAmounts(args: {
  qty: Decimal;
  unitEx: Decimal;
  discount: Decimal;
  markupPct: number;
  vatOn: boolean;
}): ProjectLineAmounts {
  const rate = markupRateFromPct(args.markupPct);
  const vatPerUnit = args.vatOn ? args.unitEx.mul(VAT_RATE) : new Decimal(0);
  const subtotalEx = args.unitEx.mul(args.qty);
  const lineVat = vatPerUnit.mul(args.qty);
  const paid = Decimal.max(new Decimal(0), subtotalEx.plus(lineVat).minus(args.discount));
  const markupOnly = paid.mul(rate);
  const withMarkup = paid.mul(markupFactorFromPct(args.markupPct));
  return { vatPerUnit, lineVat, subtotalEx, paid, markupOnly, withMarkup };
}

function rowAfterMarkup(paid: Decimal, withMarkup: Decimal | null, markupPct: number): Decimal {
  if (withMarkup && withMarkup.gt(0)) return withMarkup;
  if (paid.gt(0)) return paid.mul(markupFactorFromPct(markupPct));
  return new Decimal(0);
}

/** แสดงค่าเงินจากชีต/คำนวณ — คั่นหลัก , ทศนิยม 2 ตำแหน่ง */
export function displayProjectMoney(value: string): string {
  const stripped = value.replace(/,/g, "").trim();
  if (!stripped) return "";
  if (tryDec(stripped) === null) return value.trim();
  return formatBaht(stripped);
}

/** Gregorian DD/MM/YYYY for project cost tabs (matches pilot sheet habit). */
export function formatProjectPurchaseDate(value: string): string {
  const parsed = normalizeFlexibleDate(value);
  if (!parsed) return "";
  const [year, month, day] = parsed.split("-");
  return `${day}/${month}/${year}`;
}

export function nextProjectLineNo(tabValues: string[][]): number {
  const offset = tabValues.length > 0 ? sheetDataRowOffset(tabValues) : 1;
  let count = 0;
  for (let index = offset; index < tabValues.length; index += 1) {
    const label = (tabValues[index]?.[1] ?? "").trim();
    if (label) count += 1;
  }
  return count + 1;
}

export function buildProjectCostRows(
  doc: DraftDocument,
  pricing: PricingResult,
  opts: {
    startNo: number;
    markupPct: number;
    purchaseDate: string;
    supplier: string;
  },
): string[][] {
  const rows: string[][] = [];
  let lineNo = opts.startNo;
  const vatOn = doc.vatMode !== "none";
  const note = doc.note?.trim()
    ? `${doc.docNumber ? `${doc.docNumber} · ` : ""}${doc.note.trim()}`
    : doc.docNumber?.trim() ?? "";

  for (const line of pricing.lines) {
    if (line.isGiftOnly) continue;
    const qty = new Decimal(line.effectiveQuantity || line.originalQuantity || "0");
    if (qty.lte(0)) continue;
    const netPreVat = new Decimal(line.netPreVat || "0");
    const unitEx = qty.isZero() ? new Decimal(0) : netPreVat.div(qty);
    const discount = new Decimal(line.discountShare || "0");
    const amounts = computeProjectLineAmounts({
      qty,
      unitEx,
      discount,
      markupPct: opts.markupPct,
      vatOn,
    });

    const row = new Array(PROJECT_COST_HEADERS.length).fill("");
    row[0] = String(lineNo++);
    row[1] = line.name;
    row[2] = money(qty);
    row[3] = money(unitEx);
    row[4] = money(amounts.vatPerUnit);
    row[5] = money(amounts.lineVat);
    row[6] = money(amounts.subtotalEx);
    row[7] = money(discount);
    row[8] = money(amounts.paid);
    row[9] = money(amounts.withMarkup);
    row[10] = money(amounts.markupOnly);
    row[11] = opts.purchaseDate;
    row[12] = opts.supplier;
    row[13] = note;
    row[14] = String(opts.markupPct);
    rows.push(row);
  }
  return rows;
}

/** ค่าที่ยังพิมพ์ไม่จบ (".", "1.") ต้องไม่ทำให้หน้าล้ม — อ่านไม่ได้นับเป็น 0 */
function draftAmount(value: string | undefined): Decimal {
  return tryDec((value ?? "").trim().replace(/\.$/, "")) ?? new Decimal(0);
}

export function buildManualProjectCostRow(input: {
  lineNo: number;
  name: string;
  quantity: string;
  unitExVat: string;
  discount?: string;
  purchaseDate: string;
  supplier: string;
  note: string;
  markupPct: number;
  includeVat?: boolean;
}): string[] {
  const qty = draftAmount(input.quantity);
  const unitEx = draftAmount(input.unitExVat);
  const discount = draftAmount(input.discount);
  const vatOn = input.includeVat !== false;
  const amounts = computeProjectLineAmounts({
    qty,
    unitEx,
    discount,
    markupPct: input.markupPct,
    vatOn,
  });

  const row = new Array(PROJECT_COST_HEADERS.length).fill("");
  row[0] = String(input.lineNo);
  row[1] = input.name.trim();
  row[2] = money(qty);
  row[3] = money(unitEx);
  row[4] = money(amounts.vatPerUnit);
  row[5] = money(amounts.lineVat);
  row[6] = money(amounts.subtotalEx);
  row[7] = money(discount);
  row[8] = money(amounts.paid);
  row[9] = money(amounts.withMarkup);
  row[10] = money(amounts.markupOnly);
  row[11] = input.purchaseDate;
  row[12] = input.supplier.trim();
  row[13] = input.note.trim();
  row[14] = String(input.markupPct);
  return row;
}

/** Client preview — same math as buildManualProjectCostRow. */
export function previewManualProjectCostRow(
  input: Omit<Parameters<typeof buildManualProjectCostRow>[0], "lineNo">,
  lineNo = 0,
): string[] {
  return buildManualProjectCostRow({ ...input, lineNo: lineNo || 1 });
}

const COL_LINE_VAT = 5;
const COL_SUBTOTAL = 6;
const COL_WITH_MARKUP = 9;
const COL_PAID = 8;

export type ProjectExpenseTotals = {
  subtotal: string;
  paid: string;
  vat7: string;
  /** ยอดรวมหลังบวก % รวม Vat 7% ครั้งเดียว */
  afterMarkup: string;
  /** ผลรวมส่วนที่บวกเพิ่ม (ยอดหลังบวก % − ยอดจ่ายจริง) */
  markupOnly: string;
};

/** ยอดจ่ายจริง × (1 + %/100) — แสดงในช่องคำนวณขณะกรอก */
export function paidWithMarkupTotal(paid: string, markupPct: number): string {
  const paidDec = tryDec(paid);
  if (!paidDec) return "";
  return money(paidDec.mul(markupFactorFromPct(markupPct)));
}

export type SummarizeProjectExpenseOpts = {
  /** ใช้เมื่อแถวยังไม่มียอดคอลัมน์มาร์กอัป — เช่น preview ตาม % ในช่องกรอก */
  fallbackMarkupPct?: number;
};

export function summarizeProjectExpenseRows(
  rows: string[][],
  opts?: SummarizeProjectExpenseOpts,
): ProjectExpenseTotals {
  const fallbackMarkupPct = opts?.fallbackMarkupPct ?? 0;
  let sumSubtotal = new Decimal(0);
  let sumPaid = new Decimal(0);
  let sumVat7 = new Decimal(0);
  let sumMarkupOnly = new Decimal(0);
  let grandAfterMarkup = new Decimal(0);
  for (const row of rows) {
    if (!(row[1] ?? "").trim()) continue;
    const subtotal = tryDec(row[COL_SUBTOTAL]);
    const paid = tryDec(row[COL_PAID]);
    const withMarkup = tryDec(row[COL_WITH_MARKUP]);
    if (subtotal) sumSubtotal = sumSubtotal.plus(subtotal);
    if (!paid || paid.lte(0)) continue;
    sumPaid = sumPaid.plus(paid);
    const after = rowAfterMarkup(paid, withMarkup, fallbackMarkupPct);
    // คิด Vat ครั้งเดียว: แถวที่มี Vat ซื้อ ยอดรวม Vat อยู่แล้ว จึงแยก Vat ออกจากยอด; แถวไม่มี Vat บวก 7% เพิ่ม
    const vatIncluded = tryDec(row[COL_LINE_VAT])?.gt(0) ?? false;
    const vat = vatIncluded ? after.mul(VAT_RATE).div(VAT_RATE.plus(1)) : after.mul(VAT_RATE);
    sumVat7 = sumVat7.plus(vat);
    sumMarkupOnly = sumMarkupOnly.plus(after.minus(paid));
    grandAfterMarkup = grandAfterMarkup.plus(vatIncluded ? after : after.plus(vat));
  }

  return {
    subtotal: displayProjectMoney(money(sumSubtotal)),
    paid: displayProjectMoney(money(sumPaid)),
    vat7: displayProjectMoney(money(sumVat7)),
    afterMarkup: displayProjectMoney(money(grandAfterMarkup)),
    markupOnly: displayProjectMoney(money(sumMarkupOnly)),
  };
}
