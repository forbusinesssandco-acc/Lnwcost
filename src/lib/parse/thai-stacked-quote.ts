import type { DraftLine } from "@/types/procurement";

const THAI_UNITS = new Set([
  "แผ่น",
  "เที่ยว",
  "ชิ้น",
  "เครื่อง",
  "ชุด",
  "งาน",
  "รายการ",
  "หน่วย",
  "อัน",
  "กล่อง",
  "ตัว",
  "เมตร",
  "ล้อ",
  "ถุง",
  "ลัง",
  "ก้อน",
  "แท่ง",
  "ม้วน",
  "เส้น",
  "คัน",
  "โหล",
]);

const UNIT_OCR: Record<string, string> = {
  เย่น: "แผ่น",
  แผน: "แผ่น",
  แผ่นน: "แผ่น",
};

function cleanMoney(value: string): string {
  return value.trim().replace(/,/g, "").replace(/[^\d.]/g, "") || "0";
}

function isMoney(value: string): boolean {
  return /^[\d,]+\.\d{2}$/.test(value);
}

function isQty(value: string): boolean {
  if (isMoney(value)) return false;
  return /^\d+(?:\.\d+)?$/.test(value) && Number(value) > 0 && Number(value) < 100_000;
}

function unitName(value: string): string {
  const mapped = UNIT_OCR[value] ?? value.replace(/\.$/, "");
  return THAI_UNITS.has(mapped) ? mapped : "";
}

function repairItemName(name: string): string {
  return name
    .replace(/พิวซีเทา|พิวีซีเทา/g, "พีวีซีเทา")
    .replace(/^กาบริการจัดส่ง/, "ค่าบริการจัดส่ง")
    .replace(/บี ในน์/g, "บี ไนน์")
    .replace(/\s+/g, " ")
    .trim();
}

function amountsMatch(quantity: string, unitPrice: string, amount: string): boolean {
  const qty = Number(quantity);
  const price = Number(unitPrice);
  const total = Number(amount);
  if (!(qty > 0) || !(price > 0) || !(total > 0)) return false;
  return Math.abs(qty * price - total) <= Math.max(0.05, total * 0.002);
}

/** PaddleOCR ใบไทยวางคอลัมน์ละบรรทัด: เลขแถว / ชื่อ / จำนวน / หน่วย / ราคา / จำนวนเงิน */
export function parseThaiStackedQuoteRows(markdown: string): { lines: DraftLine[]; warnings: string[] } {
  if (!/(?:ลำดับ|ลำคับ|สำดับ|ล่าดับ)/.test(markdown) || !/จำนวนเงิน/.test(markdown)) {
    return { lines: [], warnings: [] };
  }
  const rows = markdown.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const headerAt = rows.findIndex((row) => /จำนวนเงิน/.test(row));
  if (headerAt < 0) return { lines: [], warnings: [] };

  const lines: DraftLine[] = [];
  let expected = 1;
  let pendingUnit = "";
  for (let i = headerAt + 1; i < rows.length; i++) {
    const row = rows[i]!;
    if (/^(?:ส่วนลด|รวม|ภาษี)/.test(row)) break;
    const strayUnit = unitName(row);
    if (strayUnit && row !== String(expected)) {
      pendingUnit = strayUnit;
      continue;
    }
    if (row !== String(expected)) continue;

    const nameParts: string[] = [];
    let j = i + 1;
    while (j < rows.length && !isQty(rows[j]!) && !isMoney(rows[j]!) && !/^(?:ส่วนลด|รวม)/.test(rows[j]!)) {
      nameParts.push(rows[j]!);
      j++;
    }
    if (!isQty(rows[j] ?? "")) continue;
    const quantity = rows[j]!;
    j++;
    let unit = pendingUnit || "ชิ้น";
    pendingUnit = "";
    const maybeUnit = unitName(rows[j] ?? "");
    if (maybeUnit) {
      unit = maybeUnit;
      j++;
    }
    while (j < rows.length && !isMoney(rows[j]!)) j++;
    const unitPrice = cleanMoney(rows[j] ?? "");
    const amount = cleanMoney(rows[j + 1] ?? "");
    const name = repairItemName(nameParts.join(" "));
    if (name.length < 3 || !amountsMatch(quantity, unitPrice, amount)) continue;
    lines.push({
      rowId: `stack-${lines.length + 1}`,
      name,
      sku: "",
      quantity,
      unit,
      unitPrice,
      lineDiscount: "0",
      vatRate: "",
      amount,
      spec: "",
      freeQuantity: "0",
      isFreeGift: false,
    });
    expected++;
    i = j + 1;
  }
  return { lines, warnings: lines.length ? [] : ["ไม่พบแถวใบเสนอราคาแบบคอลัมน์ละบรรทัด"] };
}
