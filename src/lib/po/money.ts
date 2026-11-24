import Decimal from "decimal.js";

export type PoMoneyLine = {
  quantity: string;
  unitPrice: string;
  discount: string;
};

export type PoTotals = {
  subtotal: string;
  billDiscount: string;
  vat: string;
  net: string;
  lineAmounts: string[];
};

function dec(value: string): Decimal {
  const cleaned = value.replace(/,/g, "").trim();
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return new Decimal(0);
  return new Decimal(cleaned);
}

function fixed(value: Decimal): string {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

/** Line amount is quantity × unit price − line discount. VAT is 7% of the total after the bill discount. */
export function poTotals(lines: PoMoneyLine[], billDiscount: string, includeVat: boolean): PoTotals {
  const lineAmounts: string[] = [];
  let subtotal = new Decimal(0);
  for (const line of lines) {
    let amount = dec(line.quantity).mul(dec(line.unitPrice)).minus(dec(line.discount));
    if (amount.isNeg()) amount = new Decimal(0);
    const rounded = amount.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    lineAmounts.push(rounded.toFixed(2));
    subtotal = subtotal.plus(rounded);
  }
  let bill = dec(billDiscount);
  if (bill.isNeg()) bill = new Decimal(0);
  bill = bill.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  let base = subtotal.minus(bill);
  if (base.isNeg()) base = new Decimal(0);
  const vat = includeVat ? base.mul("0.07").toDecimalPlaces(2, Decimal.ROUND_HALF_UP) : new Decimal(0);
  return {
    subtotal: fixed(subtotal),
    billDiscount: fixed(bill),
    vat: fixed(vat),
    net: fixed(base.plus(vat)),
    lineAmounts,
  };
}
