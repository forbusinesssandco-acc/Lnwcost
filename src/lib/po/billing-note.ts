import Decimal from "decimal.js";

export type BillingIncludedInvoice = {
  docNumber: string;
  docDate: string;
  amount: string;
};

function dec(value: string): Decimal {
  const cleaned = value.replace(/,/g, "").trim();
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return new Decimal(0);
  return new Decimal(cleaned);
}

function fixed(value: Decimal): string {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function parseBillingIncludedInvoicesJson(raw: string | undefined): BillingIncludedInvoice[] {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) return [];
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!Array.isArray(parsed)) return [];
    const rows: BillingIncludedInvoice[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const row = item as Record<string, unknown>;
      const docNumber = String(row.docNumber ?? row.n ?? "").trim();
      const docDate = String(row.docDate ?? row.d ?? "").trim();
      const amount = String(row.amount ?? row.a ?? "").replace(/,/g, "").trim();
      if (!docNumber && !amount) continue;
      rows.push({ docNumber, docDate, amount });
    }
    return rows;
  } catch {
    return [];
  }
}

export function serializeBillingIncludedInvoices(rows: BillingIncludedInvoice[]): string {
  const slim = rows
    .map((row) => ({
      docNumber: row.docNumber.trim(),
      docDate: row.docDate.trim(),
      amount: row.amount.replace(/,/g, "").trim(),
    }))
    .filter((row) => row.docNumber || row.amount);
  if (slim.length === 0) return "";
  return JSON.stringify(slim);
}

export function sumBillingIncludedInvoices(rows: BillingIncludedInvoice[]): string {
  let total = new Decimal(0);
  for (const row of rows) {
    total = total.plus(dec(row.amount));
  }
  return fixed(total);
}

export function netPayableAfterWht(netTotal: string, whtAmount: string): string {
  const net = dec(netTotal).minus(dec(whtAmount));
  if (net.isNeg()) return "0.00";
  return fixed(net);
}

export function vatBaseFromTotals(subtotal: string, billDiscount: string): string {
  let base = dec(subtotal).minus(dec(billDiscount));
  if (base.isNeg()) base = new Decimal(0);
  return fixed(base);
}