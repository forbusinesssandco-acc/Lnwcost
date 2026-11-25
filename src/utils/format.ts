function splitNumber(value: string): { sign: string; whole: string; fraction: string } {
  const trimmed = value.trim();
  const sign = trimmed.startsWith("-") ? "-" : "";
  const unsigned = sign ? trimmed.slice(1) : trimmed;
  const [whole = "0", fraction = ""] = unsigned.split(".");
  return { sign, whole: whole.replace(/[^\d]/g, "") || "0", fraction };
}

export function formatBaht(value: string): string {
  const { sign, whole, fraction } = splitNumber(value);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}${grouped}.${fraction.padEnd(2, "0").slice(0, 2)}`;
}

export function formatUnitPrice(value: string): string {
  const { sign, whole, fraction } = splitNumber(value);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}${grouped}.${fraction.padEnd(4, "0").slice(0, 4)}`;
}

const QTY_MAX_FRAC = 3;

function groupQtyThousands(digits: string): string {
  if (!digits) return digits;
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** ตัวเลขและจุดทศนิยมอย่างมากหนึ่งจุด (ทศนิยมไม่เกิน 3 ตำแหน่ง) */
export function sanitizeQtyInput(raw: string): string {
  const stripped = raw.replace(/,/g, "").replace(/[^\d.]/g, "");
  if (!stripped) return "";
  const dot = stripped.indexOf(".");
  if (dot === -1) return stripped;
  const head = stripped.slice(0, dot);
  const tail = stripped.slice(dot + 1).replace(/\./g, "").slice(0, QTY_MAX_FRAC);
  return `${head}.${tail}`;
}

/** ขณะพิมพ์จำนวน — คั่นหลัก , ทศนิยมไม่เกิน 3 ตำแหน่ง */
export function formatQtyFieldInput(raw: string): string {
  const stripped = sanitizeQtyInput(raw);
  if (!stripped) return "";
  const dot = stripped.indexOf(".");
  const head = dot === -1 ? stripped : stripped.slice(0, dot);
  const tailRaw = dot === -1 ? "" : stripped.slice(dot + 1);
  const groupedHead = groupQtyThousands(head);
  if (dot === -1) return groupedHead;
  const endsWithDot = raw.replace(/,/g, "").replace(/[^\d.]/g, "").endsWith(".");
  if (!tailRaw && endsWithDot) return `${groupedHead}.`;
  return tailRaw ? `${groupedHead}.${tailRaw}` : groupedHead;
}

export function parseQtyNumber(raw: string): number {
  const normalized = sanitizeQtyInput(raw);
  if (!normalized || normalized === ".") return 0;
  const n = Number.parseFloat(normalized);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/** แสดงจำนวน — คั่นหลัก , ไม่แสดงทศนิยมถ้าเป็นจำนวนเต็ม */
export function formatQtyAmount(value: string | number): string {
  const n = typeof value === "number" ? value : parseQtyNumber(value);
  if (!Number.isFinite(n) || n < 0) return "0";
  if (Number.isInteger(n)) return groupQtyThousands(String(n));
  const rounded = Math.round(n * 1000) / 1000;
  const [whole, frac = ""] = String(rounded).split(".");
  const grouped = groupQtyThousands(whole!);
  const trimmed = frac.replace(/0+$/, "");
  return trimmed ? `${grouped}.${trimmed}` : grouped;
}

export function formatQty(value: string): string {
  return formatQtyAmount(value);
}
