/** ชีตรวมฐานข้อมูลดิบ — แท็บตาม `REQUIRED_TABS` */
export const DATABASE_SHEET_TITLE = "ฐานข้อมูลรวม";

export function defaultSheetBase(): string {
  return DATABASE_SHEET_TITLE;
}

/** Next free title: base, then "base 2", "base 3", … */
export function uniqueSheetTitle(base: string, taken: Iterable<string>): string {
  const names = new Set(taken);
  if (!names.has(base)) return base;
  let n = 2;
  while (names.has(`${base} ${n}`)) n += 1;
  return `${base} ${n}`;
}

export function suggestedSheetTitle(taken: Iterable<string>, base = defaultSheetBase()): string {
  return uniqueSheetTitle(base.trim() || defaultSheetBase(), taken);
}