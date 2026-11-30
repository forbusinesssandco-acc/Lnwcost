import type { VatMode } from "@/types/procurement";

/** Infer VAT treatment from totals on the page, not a fixed default. */
export function inferVatModeFromMarkdown(markdown: string, lineAmounts: number[], statedTotal: number): VatMode {
  if (/ไม่มีภาษี|no\s*vat|non[-\s]?vat/i.test(markdown)) return "none";
  if (
    /รวมภาษีมูลค่าเพิ่ม\s*7\s*%?\s*แล้ว|ราคา[^\n]{0,48}รวมภาษี|vat\s*inclusive|ราคารวมภาษี/i.test(
      markdown,
    )
  ) {
    return "inclusive";
  }
  if (/ไม่รวมภาษี|exclude\s*vat|vat\s*exclusive/i.test(markdown)) return "exclusive";

  const lineSum = lineAmounts.reduce((total, amount) => total + amount, 0);
  if (statedTotal > 0 && lineSum > 0) {
    const ratio = lineSum / statedTotal;
    if (ratio >= 0.995 && ratio <= 1.005) return "inclusive";
    if (ratio >= 0.92 && ratio <= 0.935) return "exclusive";
  }
  return "exclusive";
}