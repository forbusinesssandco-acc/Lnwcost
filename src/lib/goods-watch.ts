export type GoodsWatchSource = "po" | "manual";

export type GoodsWatchItem = {
  id: string;
  source: GoodsWatchSource;
  poRecordId: string;
  title: string;
  supplierName: string;
  followUpDate: string;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function isOverdue(followUpDate: string, today: string): boolean {
  return isIsoDate(followUpDate) && isIsoDate(today) && followUpDate < today;
}

/** Monday-first month grid. `null` is a blank cell. */
export function monthCells(year: number, month: number): (number | null)[] {
  const first = new Date(year, month - 1, 1);
  const pad = (first.getDay() + 6) % 7;
  const days = new Date(year, month, 0).getDate();
  const cells: (number | null)[] = Array.from({ length: pad }, () => null);
  for (let day = 1; day <= days; day += 1) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
