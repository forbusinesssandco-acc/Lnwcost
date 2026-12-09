import { normalizeFlexibleDate } from "@/lib/dates";

/** แยกวัน/เดือน/ปี พ.ศ. สำหรับบรรทัด ....../....../....... */
export function parseSignatureDateParts(value: string): [string, string, string] {
  const trimmed = value.trim();
  if (!trimmed) return ["", "", ""];
  if (trimmed.includes("/")) {
    const parts = trimmed.split("/").map((part) => part.trim());
    if (parts.length >= 3) return [parts[0] ?? "", parts[1] ?? "", parts[2] ?? ""];
  }
  const iso = normalizeFlexibleDate(trimmed);
  if (iso) {
    const [year, month, day] = iso.split("-");
    return [day, month, String(Number(year) + 543)];
  }
  return [trimmed, "", ""];
}

/** ข้อความวันที่บน PDF เมื่อกรอกแล้ว — ไม่ใช้จุด */
export function signatureDateFilledLabel(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.includes("/")) return trimmed;
  const [day, month, year] = parseSignatureDateParts(trimmed);
  if (day && month && year) return `${day}/${month}/${year}`;
  return trimmed;
}

function fitDots(measure: (text: string) => number, targetWidth: number): string {
  if (targetWidth <= 0) return "";
  let dots = "";
  while (measure(dots + ".") <= targetWidth && dots.length < 48) dots += ".";
  return dots;
}

/** เติมจุดให้เต็มความกว้างช่วง — มีตัวเลขกึ่งกลางด้วยจุดสองข้าง */
export function signatureDateSegmentInk(
  part: string,
  segmentWidth: number,
  measure: (text: string) => number,
): string {
  const core = part.trim();
  if (!core) return fitDots(measure, segmentWidth);
  const coreWidth = measure(core);
  if (coreWidth >= segmentWidth) return core;
  const remaining = segmentWidth - coreWidth;
  const left = fitDots(measure, remaining / 2);
  const used = measure(left) + coreWidth;
  const right = fitDots(measure, Math.max(0, segmentWidth - used));
  return left + core + right;
}