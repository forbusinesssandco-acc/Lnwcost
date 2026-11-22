import { Decimal, money, tryDec } from "@/lib/money";

export type QuickCompareRowInput = {
  id: string;
  name: string;
  totalPrice: string;
  quantity: string;
};

export type QuickCompareLine = {
  id: string;
  name: string;
  unitPrice: string;
  isBest: boolean;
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
      const name = row.name.trim() || "ไม่ระบุชื่อ";
      return { id: row.id, name, perUnit };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  if (parsed.length === 0) {
    return { lines: [], winner: null };
  }

  const best = parsed.reduce((min, row) => (row.perUnit.lt(min.perUnit) ? row : min), parsed[0]!);

  const lines: QuickCompareLine[] = parsed.map((row) => {
    const isBest = row.id === best.id;
    const diff = row.perUnit.minus(best.perUnit);
    const pct = isBest ? null : diff.div(best.perUnit).times(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
    const thb = isBest ? null : money(diff);
    return {
      id: row.id,
      name: row.name,
      unitPrice: money(row.perUnit),
      isBest,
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
  const winnerLine = `ถูกสุด: ${outcome.winner.name} — ${outcome.winner.unitPrice} บาท/หน่วย`;
  const others = outcome.lines
    .filter((line) => !line.isBest)
    .map((line) => `${line.name}: แพงกว่า ${line.pctAboveBest}% (${line.thbAboveBest} บาท/หน่วย)`);
  const inputs = rows
    .filter((row) => row.totalPrice.trim() || row.quantity.trim())
    .map((row) => {
      const line = outcome.lines.find((item) => item.id === row.id);
      const label = row.name.trim() || "ไม่ระบุชื่อ";
      if (!line) return `${label}: ข้อมูลไม่ครบ`;
      return `${label}: รวม ${row.totalPrice} ÷ ${row.quantity} = ${line.unitPrice} บาท/หน่วย`;
    });
  return [header, winnerLine, ...others, "", ...inputs].join("\n");
}