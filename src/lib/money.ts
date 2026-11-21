import Decimal from "decimal.js";

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export { Decimal };

export function tryDec(value: string | undefined | null): Decimal | null {
  if (value === undefined || value === null) return null;
  const raw = value.trim().replace(/,/g, "");
  if (raw === "") return new Decimal(0);
  if (!/^-?\d+(\.\d+)?$/.test(raw)) return null;
  return new Decimal(raw);
}

export function money(value: Decimal): string {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function unitPrice(value: Decimal): string {
  return value.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

export function allocateMoney(total: Decimal, weights: Decimal[]): Decimal[] {
  const factor = new Decimal(100);
  const totalUnits = total.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).times(factor);
  const weightSum = weights.reduce((sum, weight) => sum.plus(weight), new Decimal(0));
  if (weightSum.isZero() || totalUnits.isZero()) {
    return weights.map(() => new Decimal(0));
  }

  const raws = weights.map((weight) => totalUnits.times(weight).div(weightSum));
  const floors = raws.map((raw) => raw.toDecimalPlaces(0, Decimal.ROUND_DOWN));
  let remainder = totalUnits.minus(floors.reduce((sum, floor) => sum.plus(floor), new Decimal(0)));
  const order = raws
    .map((raw, index) => ({ index, frac: raw.minus(floors[index] ?? 0) }))
    .sort((left, right) => right.frac.comparedTo(left.frac) || left.index - right.index);
  const units = floors.map((floor) => floor);

  for (const item of order) {
    if (remainder.lte(0)) break;
    units[item.index] = (units[item.index] ?? new Decimal(0)).plus(1);
    remainder = remainder.minus(1);
  }

  return units.map((unit) => (unit ?? new Decimal(0)).div(factor));
}
