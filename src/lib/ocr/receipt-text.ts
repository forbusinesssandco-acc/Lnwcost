import { readAddressLine } from "@/lib/geo/thai-area";
import type { DraftLine } from "@/types/procurement";

const SKIP_LINE = /^(รวมทั้งหมด|รวมทังหมด|รวมทั้งสิ้น|ยอดสุทธิ|grand\s*total|รวม|เงินสด|เงินทอน|cash|change|total)(?:\s|,|$)/i;
const TAX_LINE = /^(ภาษี|vat)(?:\s|,|$)/i;
const SELLER_SKIP = /^(พนักงาน|ระบบ|เสิร์ฟ|รวม|ภาษี|เงิน)/;

function repairThaiWords(text: string): string {
  return text
    .replace(/\u0E4D\u0E32/g, "\u0E33")
    .replace(/น(?:\u0E49\u0E32|\u0E32\u0E49)/g, "น้ำ")
    .replace(/ร้านคำ/g, "ร้านค้า")
    .replace(/ซิสเค้ก|ซีสเค๊ก/g, "ชีสเค้ก");
}

function formatSeller(row: string): string {
  const compact = repairThaiWords(row.replace(/[ \t]+/g, ""));
  return compact.replace(/([^\d])(\d+)$/, "$1 $2");
}

function cleanMoney(value: string): string {
  return value.replace(/,/g, "");
}

const THAI_LETTER = "[\\u0E01-\\u0E3A\\u0E40-\\u0E4E]";

/** A one-letter token such as a stray ซ next to the tax amount is not a product. */
function looksLikeItemName(row: string): boolean {
  const letters = row.replace(/[^\u0E01-\u0E3A\u0E40-\u0E4Ea-zA-Z]/g, "");
  return letters.length >= 2;
}

/** Tesseract inserts a space between nearly every Thai letter. */
export function collapseThaiSpaces(text: string): string {
  let current = text;
  const spaced = new RegExp(`(${THAI_LETTER})[ \\t]+(?=${THAI_LETTER})`, "g");
  for (let pass = 0; pass < 8; pass++) {
    const next = current.replace(spaced, "$1");
    if (next === current) break;
    current = next;
  }
  return repairThaiWords(current);
}

/** ฿ is often read as a leading 8, so ฿20.00 becomes 820.00. */
function withoutBahtEight(amount: string): string | null {
  const match = amount.match(/^8(\d+\.\d{2})$/);
  if (!match) return null;
  const next = match[1]!;
  if (!/^([1-9]\d*)\.\d{2}$/.test(next)) return null;
  return next;
}

type Priced = { name: string; amount: string };

function sum(rows: Priced[]): number {
  return rows.reduce((total, row) => total + Number.parseFloat(row.amount), 0);
}

function scoreReading(rows: Priced[]): number {
  const items = rows.filter((row) => !SKIP_LINE.test(row.name) && !TAX_LINE.test(row.name));
  const tax = rows.filter((row) => TAX_LINE.test(row.name));
  const subtotal = rows.find((row) => /^รวม(?:\s|,|$)/.test(row.name));
  const grand = rows.find((row) => /รวมทั้งหมด|รวมทังหมด|รวมทั้งสิ้น|ยอดสุทธิ|grand\s*total/.test(row.name));
  const itemSum = sum(items);
  const payable = itemSum + sum(tax);
  let error = 0;
  if (subtotal) error += Math.abs(itemSum - Number.parseFloat(subtotal.amount));
  if (grand) error += Math.abs(payable - Number.parseFloat(grand.amount));
  if (!subtotal && !grand) error += payable;
  return error;
}

function toLines(rows: Priced[]): DraftLine[] {
  const kept = rows.filter((row) => !SKIP_LINE.test(row.name) && !TAX_LINE.test(row.name));
  return kept.map((row, index) => ({
    rowId: `ocr-${index + 1}`,
    name: row.name,
    quantity: "1",
    unit: "ชิ้น",
    amount: row.amount,
    freeQuantity: "0",
    isFreeGift: false,
  }));
}

/** Plain receipt lines (name + amount) when the quotation parser finds no table. */
export function parseReceiptText(text: string): {
  supplierName: string;
  docNumber: string;
  statedTotal: string;
  supplierAddress: string;
  lines: DraftLine[];
} {
  const normalized = collapseThaiSpaces(text);
  const rows = normalized
    .split(/\r?\n/)
    .map((row) => row.trim())
    .filter(Boolean);
  let supplierName = "";
  let supplierAddress = "";
  const priced: Priced[] = [];
  const docNumber = normalized.match(/#\s*([A-Z0-9-]+)/i)?.[1]?.trim() ?? "";
  let pendingName = "";

  for (const row of rows) {
    const address = readAddressLine(row);
    if (address) {
      if (!supplierAddress) supplierAddress = address;
      pendingName = "";
      continue;
    }
    if (/^\d+\s*[x%]\b/i.test(row)) {
      pendingName = "";
      continue;
    }
    const moneyOnly = row.match(/^[฿B$]\s*([\d,]+\.\d{2})$/);
    if (moneyOnly && pendingName) {
      if (looksLikeItemName(pendingName)) {
        priced.push({ name: pendingName, amount: cleanMoney(moneyOnly[1]!) });
      }
      pendingName = "";
      continue;
    }
    const match = row.match(/^(.*?)[ \t]*[฿B$]?[ \t]*([\d,]+\.\d{2})\s*$/);
    if (!match || !match[1]?.trim()) {
      if (
        new RegExp(`^${THAI_LETTER}+(?:\\s*\\d+)?$`).test(row.replace(/[ \t]+/g, "")) &&
        !SELLER_SKIP.test(row) &&
        row.replace(/\s/g, "").length >= 2 &&
        row.length <= 40
      ) {
        const seller = formatSeller(row);
        if (!supplierName || /^ร้านค้า/.test(seller)) supplierName = seller;
      }
      if (looksLikeItemName(row)) pendingName = row;
      continue;
    }
    const name = match[1]!.trim();
    if (/^\d+(?:\.\d+)?\s*[x%]\b/i.test(name) || !looksLikeItemName(name)) continue;
    priced.push({ name, amount: cleanMoney(match[2]!) });
    pendingName = "";
  }

  const stripped = priced.map((row) => ({ name: row.name, amount: withoutBahtEight(row.amount) ?? row.amount }));
  const everyAmountHasBahtEight = priced.length >= 2 && priced.every((row) => withoutBahtEight(row.amount));
  const chosen =
    everyAmountHasBahtEight || scoreReading(stripped) + 0.001 < scoreReading(priced) ? stripped : priced;
  const lines = toLines(chosen);
  const grand = chosen.find((row) => /รวมทั้งหมด|รวมทังหมด|รวมทั้งสิ้น|ยอดสุทธิ|grand\s*total/.test(row.name));
  const statedTotal = grand?.amount ?? (lines.length > 0 ? sum(lines.map((line) => ({ name: line.name, amount: line.amount }))).toFixed(2) : "0");

  return { supplierName, docNumber, statedTotal, supplierAddress, lines };
}
