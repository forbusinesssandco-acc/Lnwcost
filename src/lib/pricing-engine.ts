import { matchKey, normalizeName } from "@/lib/fuzzy-match";
import { allocateMoney, Decimal, money, tryDec, unitPrice } from "@/lib/money";
import { convertQuantity } from "@/lib/units";
import type { VatMode } from "@/types/procurement";

export type PricingIssue =
  | "total_mismatch"
  | "discount_exceeds_subtotal"
  | "zero_effective_quantity"
  | "empty_document"
  | "missing_amount"
  | "invalid_number"
  | "gift_unit_mismatch";

export interface PricingLineInput {
  rowId: string;
  name: string;
  quantity: string;
  unit: string;
  amount?: string;
  unitPrice?: string;
  freeQuantity?: string;
  isFreeGift?: boolean;
  giftOfRowId?: string;
  sku?: string;
}

export interface PricingInput {
  vatMode: VatMode;
  billDiscount?: string;
  statedTotal: string;
  lines: PricingLineInput[];
}

export interface PricingLineResult {
  rowId: string;
  name: string;
  originalQuantity: string;
  originalUnit: string;
  freeQuantity: string;
  effectiveQuantity: string;
  standardQuantity: string;
  standardUnit: string;
  lineAmount: string;
  discountShare: string;
  netPreVat: string;
  effectiveUnitPrice: string;
  matchKey: string;
  isGiftOnly: boolean;
}

export interface PricingResult {
  lines: PricingLineResult[];
  subtotalPreVat: string;
  discountPreVat: string;
  netPreVat: string;
  vatAmount: string;
  calculatedTotal: string;
  statedTotal: string;
  difference: string;
  matches: boolean;
  canSync: boolean;
  issues: PricingIssue[];
}

interface WorkingLine {
  rowId: string;
  name: string;
  quantity: Decimal;
  unit: string;
  freeQuantity: Decimal;
  amount: Decimal | null;
  isFreeGift: boolean;
  giftOfRowId?: string;
  sku?: string;
  folded: boolean;
  invalid: boolean;
}

const VAT_MULTIPLIER = new Decimal(107).div(100);

function toPreVat(amount: Decimal, mode: VatMode): Decimal {
  if (mode === "inclusive") return amount.div(VAT_MULTIPLIER);
  return amount;
}

export function priceBill(input: PricingInput): PricingResult {
  const issues = new Set<PricingIssue>();
  const stated = tryDec(input.statedTotal);
  if (!stated) issues.add("invalid_number");

  const working: WorkingLine[] = input.lines.map((line) => {
    const quantity = tryDec(line.quantity);
    const freeQuantity = tryDec(line.freeQuantity ?? "0");
    const amount = line.amount === undefined ? null : tryDec(line.amount);
    const price = line.unitPrice === undefined ? null : tryDec(line.unitPrice);
    if (
      !quantity ||
      !freeQuantity ||
      quantity.isNegative() ||
      freeQuantity.isNegative() ||
      (line.amount !== undefined && !amount) ||
      (line.unitPrice !== undefined && !price)
    ) {
      issues.add("invalid_number");
    }
    let resolved = amount;
    if (resolved === null && price && quantity) resolved = quantity.times(price);
    if (resolved === null) issues.add("missing_amount");
    return {
      rowId: line.rowId,
      name: line.name.trim(),
      quantity: quantity ?? new Decimal(0),
      unit: line.unit,
      freeQuantity: freeQuantity ?? new Decimal(0),
      amount: resolved,
      isFreeGift: line.isFreeGift === true,
      giftOfRowId: line.giftOfRowId,
      sku: line.sku?.trim() ?? "",
      folded: false,
      invalid: !quantity || !freeQuantity || quantity.isNegative() || freeQuantity.isNegative(),
    };
  });

  if (working.length === 0) issues.add("empty_document");

  for (const gift of working) {
    const giftAmount = gift.amount ?? new Decimal(0);
    if (!gift.isFreeGift || giftAmount.gt(0)) continue;
    const target = gift.giftOfRowId
      ? working.find((line) => line.rowId === gift.giftOfRowId && line.rowId !== gift.rowId)
      : working.find(
          (line) =>
            line.rowId !== gift.rowId &&
            !line.isFreeGift &&
            normalizeName(line.name) === normalizeName(gift.name) &&
            (line.amount?.gt(0) ?? false),
        );
    if (!target) {
      issues.add("gift_unit_mismatch");
      continue;
    }
    const giftStandard = convertQuantity(gift.quantity, gift.unit);
    const onePaid = convertQuantity(new Decimal(1), target.unit);
    if (giftStandard.unit !== onePaid.unit || onePaid.quantity.isZero()) {
      issues.add("gift_unit_mismatch");
      continue;
    }
    target.freeQuantity = target.freeQuantity.plus(giftStandard.quantity.div(onePaid.quantity));
    gift.folded = true;
  }

  const priced = working.filter((line) => !line.folded);
  if (!priced.some((line) => (line.amount ?? new Decimal(0)).gt(0))) issues.add("empty_document");

  const discountInput = tryDec(input.billDiscount ?? "0");
  if (input.billDiscount !== undefined && !discountInput) issues.add("invalid_number");
  const discountExact = toPreVat(discountInput ?? new Decimal(0), input.vatMode);

  const preVat = priced.map((line) => toPreVat(line.amount ?? new Decimal(0), input.vatMode));
  const subtotal = preVat.reduce((sum, amount) => sum.plus(amount), new Decimal(0));
  if (discountExact.gt(subtotal)) issues.add("discount_exceeds_subtotal");

  const shares = allocateMoney(discountExact, preVat.map((amount) => (amount.gt(0) ? amount : new Decimal(0))));
  const exactShares = (() => {
    if (subtotal.isZero()) return preVat.map(() => new Decimal(0));
    return preVat.map((amount) => discountExact.times(amount).div(subtotal));
  })();

  const lines: PricingLineResult[] = priced.map((line, index) => {
    const effective = line.quantity.plus(line.freeQuantity);
    const standard = convertQuantity(effective, line.unit);
    const share = shares[index] ?? new Decimal(0);
    const netExact = (preVat[index] ?? new Decimal(0)).minus(exactShares[index] ?? 0);
    if ((line.amount ?? new Decimal(0)).gt(0) && effective.isZero()) issues.add("zero_effective_quantity");
    const price = standard.quantity.isZero() ? new Decimal(0) : netExact.div(standard.quantity);
    return {
      rowId: line.rowId,
      name: line.name,
      originalQuantity: line.quantity.toString(),
      originalUnit: line.unit,
      freeQuantity: line.freeQuantity.toString(),
      effectiveQuantity: effective.toString(),
      standardQuantity: standard.quantity.toString(),
      standardUnit: standard.unit,
      lineAmount: money(line.amount ?? new Decimal(0)),
      discountShare: money(share),
      netPreVat: money(netExact),
      effectiveUnitPrice: unitPrice(price),
      matchKey: matchKey(line.name, standard.unit, line.sku),
      isGiftOnly: (line.amount ?? new Decimal(0)).isZero(),
    };
  });

  const netExactBill = subtotal.minus(discountExact);
  const calculated = input.vatMode === "none" ? netExactBill : netExactBill.times(VAT_MULTIPLIER);
  const calculatedTotal = money(calculated);
  const netPreVat = money(netExactBill);
  const vatAmount = input.vatMode === "none" ? "0.00" : money(new Decimal(calculatedTotal).minus(netPreVat));
  const statedTotal = stated ? money(stated) : "0.00";
  const matches = Boolean(stated) && calculatedTotal === statedTotal && !issues.has("invalid_number");
  if (!matches && !issues.has("empty_document")) issues.add("total_mismatch");
  if (issues.has("empty_document") && stated && calculatedTotal !== statedTotal) issues.add("total_mismatch");

  const issueList = [...issues];
  const blocking = issueList.filter((issue) => issue !== "total_mismatch");
  return {
    lines,
    subtotalPreVat: money(subtotal),
    discountPreVat: money(discountExact),
    netPreVat,
    vatAmount,
    calculatedTotal,
    statedTotal,
    difference: money(new Decimal(calculatedTotal).minus(statedTotal)),
    matches,
    canSync: blocking.length === 0,
    issues: issueList,
  };
}
