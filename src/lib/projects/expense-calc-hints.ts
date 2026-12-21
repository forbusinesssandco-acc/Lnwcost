import { PROJECT_COST_HEADERS } from "@/constants/projects";
import { tryDec } from "@/lib/money";

const qty = PROJECT_COST_HEADERS[2]!;
const unit = PROJECT_COST_HEADERS[3]!;
const vatUnit = PROJECT_COST_HEADERS[4]!;
const vatLine = PROJECT_COST_HEADERS[5]!;
const subtotal = PROJECT_COST_HEADERS[6]!;
const discount = PROJECT_COST_HEADERS[7]!;
const paid = PROJECT_COST_HEADERS[8]!;
const markupTotal = PROJECT_COST_HEADERS[9]!;
const markupIncrement = PROJECT_COST_HEADERS[10]!;

/** % ที่แสดงในช่อง % บวกเพิ่ม — ใช้ในสูตรโฮเวอร์ */
export function formatMarkupPctForHint(markupPct: number): string {
  if (!Number.isFinite(markupPct)) return "0%";
  const fixed = markupPct.toFixed(2).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "") || "0";
  return `${fixed}%`;
}

/** ใช้ % ที่เก็บในชีตก่อน; แถวเก่าที่ไม่มีคอลัมน์ % คำนวณย้อนจากยอด (ยอดเล็กอาจเพี้ยนจากการปัดเศษ) */
export function markupPctFromRowValues(
  paidRaw: string,
  withMarkupRaw: string,
  storedPctRaw = "",
): number | null {
  const stored = tryDec(storedPctRaw.trim().replace(/%$/, ""));
  if (stored && stored.gte(0) && stored.lte(1000)) return stored.toNumber();
  const paidDec = tryDec(paidRaw);
  const withMarkup = tryDec(withMarkupRaw);
  if (!paidDec || !withMarkup || paidDec.lte(0)) return null;
  const pct = withMarkup.div(paidDec).minus(1).mul(100);
  if (!pct.isFinite() || pct.lt(0) || pct.gt(1000)) return null;
  return pct.toNumber();
}

/** คำอธิบายสูตรแถว — เฉพาะคอลัมน์คำนวณ */
export function rowCalcHint(columnIndex: number): string | undefined {
  switch (columnIndex) {
    case 4:
      return `${vatUnit} = ${unit} × 7%`;
    case 5:
      return `${vatLine} = ${vatUnit} × ${qty}`;
    case 6:
      return `${subtotal} = ${unit} × ${qty}`;
    case 8:
      return `${paid} = (${subtotal} + ${vatLine}) − ${discount}`;
    default:
      return undefined;
  }
}

/** ชีต L — % จากช่องที่กรอก เช่น + 20% */
export function markupTotalHint(markupPct: number): string {
  const p = formatMarkupPctForHint(markupPct);
  return `${markupTotal} = ${paid} + (${paid} × ${p})`;
}

/** ชีต M — เช่น ยอดจ่ายจริง × 20% */
export function markupIncrementHint(markupPct: number): string {
  const p = formatMarkupPctForHint(markupPct);
  return `${markupIncrement} = ${paid} × ${p}`;
}

export const SUMMARY_HINTS = {
  subtotal: `ผลรวม ${subtotal}`,
  paid: `ผลรวม ${paid}`,
  vat7: `Vat 7% = Vat ที่รวมอยู่ในผลรวม ${markupTotal}`,
  afterMarkup: `ยอดรวมหลังบวกเพิ่ม = ผลรวม ${markupTotal} (รวม Vat 7% แล้ว)`,
  markupOnly: `ผลรวม ${markupIncrement}`,
} as const;