import { Decimal, money, tryDec } from "@/lib/money";
import { QUICK_COMPARE_ARCHIVE_NOTE, QUICK_COMPARE_ARCHIVE_NOTE_WITH_VAT } from "@/lib/quick-compare-notes";

export type QuickCompareRowInput = {
  id: string;
  name: string;
  totalPrice: string;
  quantity: string;
};

export { QUICK_COMPARE_ARCHIVE_NOTE, QUICK_COMPARE_ARCHIVE_NOTE_WITH_VAT } from "@/lib/quick-compare-notes";

const QUICK_COMPARE_VAT_MULT = new Decimal(107).div(100);

export function isQuickCompareArchiveNote(note: string): boolean {
  return note === QUICK_COMPARE_ARCHIVE_NOTE || note === QUICK_COMPARE_ARCHIVE_NOTE_WITH_VAT;
}

export function quickCompareTotalWithVat(preVat: string): string | null {
  const d = tryDec(preVat.replace(/,/g, ""));
  if (d === null || d.lt(0)) return null;
  return formatQuickCompareAmount(money(d.times(QUICK_COMPARE_VAT_MULT)));
}

export function quickComparePreVatFromGross(gross: string): string | null {
  const d = tryDec(gross.replace(/,/g, ""));
  if (d === null || d.lt(0)) return null;
  return money(d.div(QUICK_COMPARE_VAT_MULT));
}

function quickCompareAmountsEqual(left: string, right: string): boolean {
  const a = tryDec(left.replace(/,/g, ""));
  const b = tryDec(right.replace(/,/g, ""));
  return a !== null && b !== null && a.eq(b);
}

/** ยอดในช่องเป็นราคารวมหลังบวก VAT หนึ่งชั้น (เช่น 70 → 74.9) */
export function quickCompareTotalIsSingleVatGross(total: string): boolean {
  const pre = quickComparePreVatFromGross(total);
  if (!pre) return false;
  const back = quickCompareTotalWithVat(pre);
  if (!back || !quickCompareAmountsEqual(total, back)) return false;
  const preDec = tryDec(pre.replace(/,/g, ""));
  return preDec !== null && preDec.mod(1).eq(0);
}

/** แก้ยอดที่ถูกบวก VAT ซ้อน (เช่น 80.14 → 74.9) */
export function quickCompareRepairDoubleVatTotal(total: string): string {
  const mid = quickComparePreVatFromGross(total);
  if (!mid) return total;
  const base = quickComparePreVatFromGross(mid);
  if (!base) return total;
  const baseDec = tryDec(base.replace(/,/g, ""));
  if (baseDec === null || !baseDec.mod(1).eq(0)) return total;
  const midFromBase = quickCompareTotalWithVat(base);
  const stacked = quickCompareTotalWithVat(mid);
  if (
    midFromBase &&
    stacked &&
    quickCompareAmountsEqual(mid, midFromBase) &&
    quickCompareAmountsEqual(stacked, total)
  ) {
    return formatQuickCompareAmount(mid) || mid;
  }
  return total;
}

/** Inline validation for ราคารวม / จำนวน (blur); empty is allowed. */
export function validateQuickCompareDecimalField(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (tryDec(trimmed.replace(/,/g, "")) === null) return "ใส่ตัวเลขเท่านั้น";
  return null;
}

export function normalizeQuickCompareSessionVatRows(
  rows: QuickCompareRowInput[],
  addVatOnPromote: boolean,
  rowTotalsIncludeVat: boolean,
): {
  rows: QuickCompareRowInput[];
  addVatOnPromote: boolean;
  rowTotalsIncludeVat: boolean;
  changed: boolean;
} {
  if (!addVatOnPromote) {
    return { rows, addVatOnPromote: false, rowTotalsIncludeVat: false, changed: false };
  }

  let changed = false;
  const nextRows = rows.map((row) => {
    const raw = row.totalPrice.trim();
    if (!raw) return row;
    const repaired = quickCompareRepairDoubleVatTotal(raw);
    if (!quickCompareAmountsEqual(raw, repaired)) {
      changed = true;
      return { ...row, totalPrice: repaired };
    }
    return row;
  });

  if (!rowTotalsIncludeVat) {
    // legacy flag without converted totals — ค่าตั้งต้นปิดโหมด VAT; ถอนยอดรวม VAT ที่ค้างในช่องกลับเป็นยอดก่อน VAT
    const preVatRows = nextRows.map((row) => {
      const raw = row.totalPrice.trim();
      if (!raw || !quickCompareTotalIsSingleVatGross(raw)) return row;
      const pre = quickComparePreVatFromGross(raw);
      if (!pre) return row;
      changed = true;
      return { ...row, totalPrice: formatQuickCompareAmount(pre) || pre };
    });
    return {
      rows: preVatRows,
      addVatOnPromote: false,
      rowTotalsIncludeVat: false,
      changed: true,
    };
  }

  return {
    rows: nextRows,
    addVatOnPromote: true,
    rowTotalsIncludeVat: true,
    changed,
  };
}

export function applyQuickCompareVatToRows(
  rows: QuickCompareRowInput[],
  includeVat: boolean,
  options?: { rowsAlreadyIncludeVat?: boolean },
): QuickCompareRowInput[] {
  const already = options?.rowsAlreadyIncludeVat === true;
  return rows.map((row) => {
    const raw = row.totalPrice.trim();
    if (!raw) return row;
    if (includeVat) {
      if (already || quickCompareTotalIsSingleVatGross(raw)) return row;
      const next = quickCompareTotalWithVat(raw);
      return next ? { ...row, totalPrice: next } : row;
    }
    if (!already) return row;
    const next = quickComparePreVatFromGross(raw);
    return next ? { ...row, totalPrice: formatQuickCompareAmount(next) || next } : row;
  });
}

/** ยอดที่แสดงบนหน้าหลัก — รวม VAT แล้วถ้ามาจากโหมดบวก VAT */
export function quickCompareArchiveTotal(draft: {
  note: string;
  statedTotal: string;
  lines: { amount: string }[];
}): string | null {
  if (!isQuickCompareArchiveNote(draft.note)) return null;
  const raw = draft.statedTotal?.trim() || draft.lines[0]?.amount?.trim();
  return raw || null;
}

function groupThousands(digits: string): string {
  if (!digits) return digits;
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** ช่องราคา/จำนวน — ตัวเลขกับจุดทศนิยมอย่างมากหนึ่งจุด (ทศนิยมไม่เกิน 2 ตำแหน่ง) */
export function sanitizeDecimalFieldInput(raw: string): string {
  const stripped = raw.replace(/,/g, "").replace(/[^\d.]/g, "");
  const dot = stripped.indexOf(".");
  if (dot === -1) return stripped;
  const head = stripped.slice(0, dot);
  const tail = stripped.slice(dot + 1).replace(/\./g, "").slice(0, 2);
  return `${head}.${tail}`;
}

/** ขณะพิมพ์ — คั่นหลักด้วย , คงทศนิยมได้สูงสุด 2 ตำแหน่ง */
export function formatQuickCompareFieldInput(raw: string): string {
  const stripped = raw.replace(/,/g, "").replace(/[^\d.]/g, "");
  if (!stripped) return "";
  const dot = stripped.indexOf(".");
  const head = dot === -1 ? stripped : stripped.slice(0, dot);
  const tailRaw = dot === -1 ? "" : stripped.slice(dot + 1).replace(/\./g, "");
  const tail = tailRaw.slice(0, 2);
  const groupedHead = groupThousands(head);
  if (dot === -1) return groupedHead;
  const endsWithDot = stripped.endsWith(".");
  if (tail === "" && endsWithDot) return `${groupedHead}.`;
  return `${groupedHead}.${tail}`;
}

/** แสดงตัวเลขสูงสุด 2 ทศนิยม — คั่นหลัก , ไม่แสดง .00 หรือศูนย์ท้าย (ปัดเศษเมื่อ blur) */
export function formatQuickCompareAmount(value: string): string {
  const stripped = value.replace(/,/g, "").replace(/[^\d.]/g, "");
  const dot = stripped.indexOf(".");
  const normalized =
    dot === -1
      ? stripped
      : `${stripped.slice(0, dot)}.${stripped.slice(dot + 1).replace(/\./g, "")}`;
  if (!normalized) return "";
  const d = tryDec(normalized);
  if (d === null) return formatQuickCompareFieldInput(value);
  const rounded = d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const [whole, frac = "00"] = rounded.toFixed(2).split(".");
  const grouped = groupThousands(whole!);
  if (frac === "00") return grouped;
  if (frac.endsWith("0")) return `${grouped}.${frac[0]}`;
  return `${grouped}.${frac}`;
}

export type QuickCompareTone = "best" | "tie" | "above";

/** คั่นชื่อรายการในข้อความ UI (เทียบแล้ว) */
export const QUICK_COMPARE_NAME_SEP = " / ";

export type QuickCompareLine = {
  id: string;
  name: string;
  unitPrice: string;
  isBest: boolean;
  compareTone: QuickCompareTone | null;
  /** จำนวนรายการที่ราคา/หน่วยเท่าต่ำสุด (เฉพาะแถวที่อยู่ที่ต่ำสุด) */
  tiedBestCount: number | null;
  /** ชื่อรายการอื่นที่ราคา/หน่วยเท่าต่ำสุด — คั่นด้วย ", " */
  tiedBestPeerNames: string | null;
  /** ชื่อทุกรายการที่ราคา/หน่วยต่ำสุด — ใช้เป็นอ้างอิงใน「แพงกว่า」 */
  cheapestRefNames: string;
  pctAboveBest: string | null;
  thbAboveBest: string | null;
};

export type QuickCompareOutcome = {
  lines: QuickCompareLine[];
  winner: QuickCompareLine | null;
};

export function analyzeQuickCompare(rows: QuickCompareRowInput[]): QuickCompareOutcome {
  const parsed = rows
    .map((row) => {
      if (!row.totalPrice.trim() || !row.quantity.trim()) return null;
      const total = tryDec(row.totalPrice);
      const qty = tryDec(row.quantity);
      if (total === null || qty === null || !qty.gt(0) || total.lt(0)) return null;
      const perUnit = total.div(qty);
      const name = row.name.trim() || "ไม่ระบุรายการ";
      return { id: row.id, name, perUnit };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  if (parsed.length === 0) {
    return { lines: [], winner: null };
  }

  const best = parsed.reduce((min, row) => (row.perUnit.lt(min.perUnit) ? row : min), parsed[0]!);
  const atMinRows = parsed.filter((row) => row.perUnit.eq(best.perUnit));
  const tiedAtMin = atMinRows.length;
  const cheapestRefNames = atMinRows.map((row) => row.name).join(QUICK_COMPARE_NAME_SEP);

  const lines: QuickCompareLine[] = parsed.map((row) => {
    const atMin = row.perUnit.eq(best.perUnit);
    const isBest = atMin;
    const diff = row.perUnit.minus(best.perUnit);
    const pct = atMin
      ? null
      : diff.div(best.perUnit).times(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
    const thb = atMin ? null : money(diff);
    let compareTone: QuickCompareTone | null = null;
    if (row.perUnit.gt(best.perUnit)) {
      compareTone = "above";
    } else if (atMin) {
      compareTone = "best";
    }
    const tiedBestPeerNames =
      atMin && tiedAtMin > 1
        ? atMinRows
            .filter((peer) => peer.id !== row.id)
            .map((peer) => peer.name)
            .join(QUICK_COMPARE_NAME_SEP)
        : null;
    return {
      id: row.id,
      name: row.name,
      unitPrice: money(row.perUnit),
      isBest,
      compareTone,
      tiedBestCount: atMin ? tiedAtMin : null,
      tiedBestPeerNames,
      cheapestRefNames,
      pctAboveBest: pct,
      thbAboveBest: thb,
    };
  });

  const winner = lines.find((line) => line.isBest) ?? null;
  return { lines, winner };
}

export function buildQuickCompareShareText(
  rows: QuickCompareRowInput[],
  outcome: QuickCompareOutcome,
): string {
  if (!outcome.winner) return "";
  const header = "เทียบราคาเร็ว";
  const refNames = outcome.winner.cheapestRefNames;
  const tiedCount = outcome.winner.tiedBestCount ?? 1;
  const winnerLine =
    tiedCount > 1
      ? `ถูกสุด: ${refNames} ${outcome.winner.unitPrice} บาท/หน่วย`
      : `ถูกสุด: ${outcome.winner.name} ${outcome.winner.unitPrice} บาท/หน่วย`;
  const others = outcome.lines
    .filter((line) => !line.isBest)
    .map(
      (line) =>
        `${line.name}: แพงกว่า ${refNames} ${line.pctAboveBest}% (${line.thbAboveBest} บาท/หน่วย)`,
    );
  const inputs = rows
    .filter((row) => row.totalPrice.trim() || row.quantity.trim())
    .map((row) => {
      const line = outcome.lines.find((item) => item.id === row.id);
      const label = row.name.trim() || "ไม่ระบุรายการ";
      if (!line) return `${label}: ข้อมูลไม่ครบ`;
      return `${label}: รวม ${row.totalPrice} ÷ ${row.quantity} = ${line.unitPrice} บาท/หน่วย`;
    });
  return [header, winnerLine, ...others, "", ...inputs].join("\n");
}