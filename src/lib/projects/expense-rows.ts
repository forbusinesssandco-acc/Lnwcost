import { PROJECT_COST_HEADERS } from "@/constants/projects";
import { normalizeFlexibleDate } from "@/lib/dates";
import { Decimal, money, tryDec } from "@/lib/money";
import type { PricingResult } from "@/lib/pricing-engine";
import type { DraftDocument } from "@/types/procurement";
import { sheetDataRowOffset } from "@/lib/sheets/sheet-header-rows";

const VAT_RATE = new Decimal("0.07");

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
  const markupFactor = new Decimal(1).plus(new Decimal(opts.markupPct || 0).div(100));
  const note = doc.note?.trim()
    ? `${doc.docNumber ? `${doc.docNumber} · ` : ""}${doc.note.trim()}`
    : doc.docNumber?.trim() ?? "";

  for (const line of pricing.lines) {
    if (line.isGiftOnly) continue;
    const qty = new Decimal(line.effectiveQuantity || line.originalQuantity || "0");
    if (qty.lte(0)) continue;
    const netPreVat = new Decimal(line.netPreVat || "0");
    const unitEx = qty.isZero() ? new Decimal(0) : netPreVat.div(qty);
    const vatPerUnit = vatOn ? unitEx.mul(VAT_RATE) : new Decimal(0);
    const lineVat = vatPerUnit.mul(qty);
    const subtotalEx = unitEx.mul(qty);
    const discount = new Decimal(line.discountShare || "0");
    const paid = subtotalEx.plus(lineVat);
    const withMarkup = paid.mul(markupFactor);
    const markupOnly = withMarkup.minus(paid);

    const row = new Array(PROJECT_COST_HEADERS.length).fill("");
    row[0] = String(lineNo++);
    row[1] = line.name;
    row[2] = money(qty);
    row[3] = money(unitEx);
    row[4] = money(vatPerUnit);
    row[5] = money(lineVat);
    row[6] = money(subtotalEx);
    row[7] = money(discount);
    row[8] = money(paid);
    row[9] = money(withMarkup);
    row[10] = money(markupOnly);
    row[11] = opts.purchaseDate;
    row[12] = opts.supplier;
    row[13] = note;
    rows.push(row);
  }
  return rows;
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
  const qty = new Decimal(input.quantity.replace(/,/g, "").trim() || "0");
  const unitEx = new Decimal(input.unitExVat.replace(/,/g, "").trim() || "0");
  const discount = new Decimal(input.discount?.replace(/,/g, "").trim() || "0");
  const vatOn = input.includeVat !== false;
  const markupFactor = new Decimal(1).plus(new Decimal(input.markupPct || 0).div(100));
  const vatPerUnit = vatOn ? unitEx.mul(VAT_RATE) : new Decimal(0);
  const lineVat = vatPerUnit.mul(qty);
  const subtotalEx = unitEx.mul(qty);
  const paidBeforeDiscount = subtotalEx.plus(lineVat);
  const paid = Decimal.max(new Decimal(0), paidBeforeDiscount.minus(discount));
  const withMarkup = paid.mul(markupFactor);
  const markupOnly = withMarkup.minus(paid);

  const row = new Array(PROJECT_COST_HEADERS.length).fill("");
  row[0] = String(input.lineNo);
  row[1] = input.name.trim();
  row[2] = money(qty);
  row[3] = money(unitEx);
  row[4] = money(vatPerUnit);
  row[5] = money(lineVat);
  row[6] = money(subtotalEx);
  row[7] = money(discount);
  row[8] = money(paid);
  row[9] = money(withMarkup);
  row[10] = money(markupOnly);
  row[11] = input.purchaseDate;
  row[12] = input.supplier.trim();
  row[13] = input.note.trim();
  return row;
}

/** Client preview — same math as buildManualProjectCostRow. */
export function previewManualProjectCostRow(
  input: Omit<Parameters<typeof buildManualProjectCostRow>[0], "lineNo">,
  lineNo = 0,
): string[] {
  return buildManualProjectCostRow({ ...input, lineNo: lineNo || 1 });
}

const COL_SUBTOTAL = 6;
const COL_PAID = 8;
const COL_MARKUP_ONLY = 10;

export type ProjectExpenseTotals = {
  subtotal: string;
  paid: string;
  vat7: string;
  grandTotal: string;
};

/** Vat 7% = Σ(จำนวน x ราคา) + Σ(ยอดจ่ายจริง); ยอดรวม = Σ(ยอดบวกเพิ่ม) + Vat 7% */
/** ยอดจ่ายจริง × (1 + %/100) — อัปเดตตาม % บวกเพิ่มในหน้ารายละเอียด Project */
export function paidWithMarkupTotal(paid: string, markupPct: number): string {
  const paidDec = tryDec(paid);
  if (!paidDec) return "";
  const factor = new Decimal(1).plus(new Decimal(markupPct || 0).div(100));
  return money(paidDec.mul(factor));
}

export function summarizeProjectExpenseRows(rows: string[][]): ProjectExpenseTotals {
  let sumSubtotal = new Decimal(0);
  let sumPaid = new Decimal(0);
  let sumMarkupOnly = new Decimal(0);

  for (const row of rows) {
    if (!(row[1] ?? "").trim()) continue;
    const subtotal = tryDec(row[COL_SUBTOTAL]);
    const paid = tryDec(row[COL_PAID]);
    const markupOnly = tryDec(row[COL_MARKUP_ONLY]);
    if (subtotal) sumSubtotal = sumSubtotal.plus(subtotal);
    if (paid) sumPaid = sumPaid.plus(paid);
    if (markupOnly) sumMarkupOnly = sumMarkupOnly.plus(markupOnly);
  }

  const vat7 = sumSubtotal.plus(sumPaid);
  const grandTotal = sumMarkupOnly.plus(vat7);
  return {
    subtotal: money(sumSubtotal),
    paid: money(sumPaid),
    vat7: money(vat7),
    grandTotal: money(grandTotal),
  };
}
