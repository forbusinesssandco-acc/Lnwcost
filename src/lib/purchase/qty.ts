export function parsePurchaseQty(value: string): number {
  const n = Number.parseFloat(value.replace(/,/g, "").trim());
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function formatPurchaseQty(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  const rounded = Math.round(value * 1000) / 1000;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}