import { mergePoLineDescription, splitPoLineDescription } from "@/lib/line-item-display";
import { poTotals } from "@/lib/po/money";
import type { PoLaunchLine } from "@/lib/po/types";
import { formatQtyAmount, parseQtyNumber } from "@/utils/format";

export function qtyOf(value: string): number {
  return parseQtyNumber(value);
}

export function poLineAmount(line: PoLaunchLine): string {
  return poTotals(
    [{ quantity: line.quantity, unitPrice: line.unitPrice, discount: line.discount }],
    "0",
    false,
  ).lineAmounts[0]!;
}

export function normalizePoLaunchLine(line: PoLaunchLine): PoLaunchLine {
  if (line.itemDetail !== undefined) return line;
  const split = splitPoLineDescription(line.description);
  return {
    ...line,
    description: split.primary,
    itemDetail: split.secondary,
  };
}

export function newPoLine(partial?: Partial<PoLaunchLine>): PoLaunchLine {
  return normalizePoLaunchLine({
    id: crypto.randomUUID(),
    description: "",
    itemDetail: "",
    quantity: "1",
    unit: "",
    unitPrice: "",
    discount: "0",
    ...partial,
  });
}

export function qtyLabel(value: string): string {
  const n = qtyOf(value);
  if (n <= 0) return "1";
  return formatQtyAmount(n);
}

export function poLineNameAndDetail(line: PoLaunchLine): { primary: string; detail: string } {
  if (line.itemDetail !== undefined) {
    return { primary: line.description, detail: line.itemDetail };
  }
  const split = splitPoLineDescription(line.description);
  return { primary: split.primary, detail: split.secondary };
}

export function poLineDescriptionForExport(line: PoLaunchLine): string {
  const { primary, detail } = poLineNameAndDetail(line);
  return mergePoLineDescription(primary, detail);
}