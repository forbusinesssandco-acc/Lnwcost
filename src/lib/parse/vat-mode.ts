import type { VatMode } from "@/types/procurement";

function nearlyEqual(left: number, right: number): boolean {
  return Math.abs(left - right) <= Math.max(1, Math.abs(right) * 0.005);
}

/** Use printed totals when they already decide inclusive vs exclusive. */
export function vatModeFromAmounts(
  lineSum: number,
  statedTotal: number,
  billDiscount: number,
  fallback: VatMode,
): VatMode {
  if (fallback === "none") return "none";
  if (!(statedTotal > 0) || !(lineSum > 0)) return fallback;
  if (nearlyEqual(lineSum, statedTotal)) return "inclusive";
  const net = lineSum - (Number.isFinite(billDiscount) ? billDiscount : 0);
  if (net > 0 && nearlyEqual(net * 1.07, statedTotal)) return "exclusive";
  if (nearlyEqual(lineSum * 1.07, statedTotal)) return "exclusive";
  return fallback;
}

/** Infer VAT treatment from totals on the page, not a fixed default. */
export function inferVatModeFromMarkdown(
  markdown: string,
  lineAmounts: number[],
  statedTotal: number,
  billDiscount = 0,
): VatMode {
  if (/ไม่มีภาษี|no\s*vat|non[-\s]?vat/i.test(markdown)) return "none";

  const lineSum = lineAmounts.reduce((total, amount) => total + amount, 0);
  const fromTotals = vatModeFromAmounts(lineSum, statedTotal, billDiscount, "exclusive");
  if (fromTotals === "inclusive") return "inclusive";
  if (
    statedTotal > 0 &&
    lineSum > 0 &&
    (nearlyEqual((lineSum - billDiscount) * 1.07, statedTotal) || nearlyEqual(lineSum * 1.07, statedTotal))
  ) {
    return "exclusive";
  }

  if (/ไม่รวมภาษี|exclude\s*vat|vat\s*exclusive/i.test(markdown)) return "exclusive";
  if (
    /รวมภาษีมูลค่าเพิ่ม\s*7\s*%?\s*แล้ว|ราคา[^\n]{0,48}รวมภาษี|vat\s*inclusive|ราคารวมภาษี/i.test(
      markdown,
    )
  ) {
    return "inclusive";
  }

  if (statedTotal > 0 && lineSum > 0) {
    const ratio = lineSum / statedTotal;
    if (ratio >= 0.995 && ratio <= 1.005) return "inclusive";
    if (ratio >= 0.92 && ratio <= 0.935) return "exclusive";
  }
  return "exclusive";
}
