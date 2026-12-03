const THAI_MONTHS: Record<string, string> = {
  มกราคม: "01",
  กุมภาพันธ์: "02",
  มีนาคม: "03",
  เมษายน: "04",
  พฤษภาคม: "05",
  มิถุนายน: "06",
  กรกฎาคม: "07",
  สิงหาคม: "08",
  กันยายน: "09",
  ตุลาคม: "10",
  พฤศจิกายน: "11",
  ธันวาคม: "12",
  "ม.ค.": "01",
  "ก.พ.": "02",
  "มี.ค.": "03",
  "เม.ย.": "04",
  "พ.ค.": "05",
  "มิ.ย.": "06",
  "ก.ค.": "07",
  "ส.ค.": "08",
  "ก.ย.": "09",
  "ต.ค.": "10",
  "พ.ย.": "11",
  "ธ.ค.": "12",
};

function civilYear(year: number): number {
  if (!Number.isFinite(year)) return NaN;
  return year > 2400 ? year - 543 : year;
}

function iso(year: number, month: number, day: number): string {
  const y = civilYear(year);
  if (!Number.isFinite(y) || month < 1 || month > 12 || day < 1 || day > 31) return "";
  const date = new Date(Date.UTC(y, month - 1, day));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return "";
  return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Accepts ISO, d/m/y, y/m/d, dotted or dashed, Buddhist years, and Thai month names. Unknown values become empty. */
export function normalizeFlexibleDate(value: string): string {
  const text = value.trim().replace(/\s+/g, " ");
  if (!text) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const [year, month, day] = text.split("-").map(Number);
    return iso(year!, month!, day!);
  }

  const thai = text.match(
    /(\d{1,2})\s+(มกราคม|กุมภาพันธ์|มีนาคม|เมษายน|พฤษภาคม|มิถุนายน|กรกฎาคม|สิงหาคม|กันยายน|ตุลาคม|พฤศจิกายน|ธันวาคม|ม\.ค\.|ก\.พ\.|มี\.ค\.|เม\.ย\.|พ\.ค\.|มิ\.ย\.|ก\.ค\.|ส\.ค\.|ก\.ย\.|ต\.ค\.|พ\.ย\.|ธ\.ค\.)\s+(\d{4})/,
  );
  if (thai) {
    const month = Number(THAI_MONTHS[thai[2] ?? ""] ?? 0);
    return iso(Number(thai[3]), month, Number(thai[1]));
  }

  const parts = text.split(/[./-]/).map((part) => part.trim()).filter(Boolean);
  if (parts.length === 3 && parts.every((part) => /^\d{1,4}$/.test(part))) {
    const [a, b, c] = parts.map(Number) as [number, number, number];
    if (String(parts[0]).length === 4) return iso(a, b, c);
    return iso(c, b, a);
  }

  const compact = text.match(/^(\d{2})(\d{2})(\d{4})$/);
  if (compact) return iso(Number(compact[3]), Number(compact[2]), Number(compact[1]));
  return "";
}

export const THAI_MONTH_SHORT = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
] as const;

export const THAI_WEEKDAY_SHORT = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"] as const;

export function toIsoDate(year: number, month: number, day: number): string {
  return iso(year, month, day);
}

export function todayIsoDate(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function parseIsoDate(value: string): { year: number; month: number; day: number } | null {
  const parsed = normalizeFlexibleDate(value);
  if (!parsed) return null;
  const [year, month, day] = parsed.split("-").map(Number);
  if (!year || !month || !day) return null;
  return { year, month, day };
}

export function beYear(civilYear: number): number {
  return civilYear + 543;
}

/** Monday-index grid padding: week starts Sunday (getDay 0 = Sun). */
export function monthDayGrid(civilYear: number, month: number): (number | null)[] {
  const first = new Date(civilYear, month - 1, 1);
  const leading = first.getDay();
  const total = new Date(civilYear, month, 0).getDate();
  const cells: (number | null)[] = Array.from({ length: leading }, () => null);
  for (let day = 1; day <= total; day += 1) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/** วันนี้ตามปฏิทินเครื่องผู้ใช้ (ไม่ใช้ UTC จาก toISOString) */
export function localCalendarIsoDate(date = new Date()): string {
  const raw = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return normalizeFlexibleDate(raw) || raw;
}

/** Thai display form. Stored values stay civil ISO; the year shown is always พ.ศ. (DD{sep}MM{sep}BBBB). */
export function formatDisplayDate(value: string, sep: "/" | "-" = "-"): string {
  const parsed = normalizeFlexibleDate(value);
  if (!parsed) return "";
  const [year, month, day] = parsed.split("-");
  const be = Number(year) + 543;
  return `${day}${sep}${month}${sep}${be}`;
}
