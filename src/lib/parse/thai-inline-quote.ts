import type { DraftLine } from "@/types/procurement";

const THAI_UNITS =
  "แผ่น|เที่ยว|งวด|ชิ้น|เครื่อง|ชุด|งาน|รายการ|หน่วย|อัน|กล่อง|ตัว|เมตร|ล้อ|ถุง|ลัง|ก้อน|แท่ง|ม้วน|เส้น|คัน|ตัว|โหล";

function cleanMoney(value: string): string {
  return value.trim().replace(/,/g, "").replace(/[^\d.]/g, "") || "0";
}

/** Suthisa-style quotes: `1GREY PVC…2แผ่น1,775.703,551.40` on one line after pdfjs layout. */
export function parseThaiInlineQuoteRows(markdown: string): { lines: DraftLine[]; warnings: string[] } {
  const unit = `(?:${THAI_UNITS})`;
  const row = new RegExp(`^(\\d+)(.+)(\\d+)(${unit})([\\d,]+\\.\\d{2})([\\d,]+\\.\\d{2})$`);
  const lines: DraftLine[] = [];
  const gluedQtyPrice = /^(\d+)(.+?)(\d)(\d{3},\d{3}\.\d{2})(\d{3},\d{3}\.\d{2})$/;
  for (const raw of markdown.split(/\r?\n/)) {
    const trimmed = raw.trim();
    const glued = trimmed.match(gluedQtyPrice);
    if (glued) {
      const quantity = cleanMoney(glued[3]!);
      const unitPrice = cleanMoney(glued[4]!);
      const amount = cleanMoney(glued[5]!);
      if (Number(quantity) > 0 && Number(amount) > 0) {
        lines.push({
          rowId: `inline-${lines.length + 1}`,
          name: glued[2]!.replace(/\s+/g, " ").trim(),
          sku: "",
          quantity,
          unit: "งาน",
          unitPrice,
          lineDiscount: "0",
          vatRate: "",
          amount,
          spec: "",
          freeQuantity: "0",
          isFreeGift: false,
        });
        continue;
      }
    }
    const match = trimmed.match(row);
    if (!match) continue;
    const quantity = cleanMoney(match[3]!);
    const unitPrice = cleanMoney(match[5]!);
    const amount = cleanMoney(match[6]!);
    if (Number(quantity) <= 0 || Number(amount) <= 0) continue;
    const name = match[2]!.replace(/\s+/g, " ").trim();
    if (name.length < 3) continue;
    lines.push({
      rowId: `inline-${lines.length + 1}`,
      name,
      sku: "",
      quantity,
      unit: match[4]!,
      unitPrice,
      lineDiscount: "0",
      vatRate: "",
      amount,
      spec: "",
      freeQuantity: "0",
      isFreeGift: false,
    });
  }
  return { lines, warnings: lines.length ? [] : ["ไม่พบแถวใบเสนอราคาแบบบรรทัดเดียว"] };
}