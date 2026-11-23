import { brand } from "@/config/brand";

export function defaultSheetBase(): string {
  return brand.name ? `${brand.name} ข้อมูลจัดซื้อ` : "ข้อมูลจัดซื้อ";
}

/** Next free title: base, then "base 2", "base 3", … */
export function uniqueSheetTitle(base: string, taken: Iterable<string>): string {
  const names = new Set(taken);
  if (!names.has(base)) return base;
  let n = 2;
  while (names.has(`${base} ${n}`)) n += 1;
  return `${base} ${n}`;
}

export function suggestedSheetTitle(taken: Iterable<string>): string {
  return uniqueSheetTitle(defaultSheetBase(), taken);
}