import type { DraftLine } from "@/types/procurement";

function cleanMoney(value: string): string {
  return value.trim().replace(/,/g, "").replace(/[^\d.]/g, "") || "0";
}

const HEADER_WORDS =
  /^(?:S\/N|Item|Quantity|Unit Price|Amount|THB|Remarks|Sub Total|VAT|Total|Confirmation of Purchase)$/i;

function itemCode(line: string): string | null {
  if (/^\d+\s+[A-Z0-9][A-Z0-9-]+$/.test(line)) return line.replace(/^\d+\s+/, "");
  if (/^[A-Z0-9][A-Z0-9-]{4,}$/.test(line)) return line;
  return null;
}

/** Vision OCR often stacks English quote rows as one field per line instead of pipe tables. */
export function parseEnglishStackedQuoteLines(text: string): DraftLine[] {
  if (!/quotation/i.test(text)) return [];
  const end = text.search(/\b(?:Remarks|Sub Total)\b/i);
  const start = text.search(/\b(?:S\/N|Item)\b[\s\S]{0,400}?\b(?:Unit Price|Amount)\b/i);
  const chunk = text.slice(start >= 0 ? start : 0, end >= 0 ? end : undefined);
  const rows = chunk.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const lines: DraftLine[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    if (HEADER_WORDS.test(row)) continue;
    if (row === "1" && rows[i + 1] === "1") {
      // lone qty placeholders handled inside block
    }

    let sku = itemCode(row);
    const skipSn = /^\d+$/.test(row) && itemCode(rows[i + 1] ?? "");
    if (!sku && skipSn) {
      sku = itemCode(rows[i + 1]!) ?? null;
      if (sku) i += 1;
    }
    if (!sku) continue;

    let j = i + 1;
    const moneys: string[] = [];
    const qtyCandidates: string[] = [];
    const nameParts: string[] = [];
    while (j < rows.length && j < i + 14) {
      const line = rows[j]!;
      if (itemCode(line)) break;
      if (HEADER_WORDS.test(line)) {
        j++;
        continue;
      }
      const moneyHits = [...line.matchAll(/([\d,]+\.\d{2})/g)].map((m) => cleanMoney(m[1] ?? ""));
      if (moneyHits.length > 0) {
        moneys.push(...moneyHits);
        j++;
        break;
      }
      if (/^THB$/i.test(line)) {
        j++;
        continue;
      }
      if (/^\d+$/.test(line)) {
        qtyCandidates.push(line);
        j++;
        continue;
      }
      if (/[A-Za-z]{4,}/.test(line) && line.length >= 8) nameParts.push(line);
      j++;
    }
    while (j < rows.length && j < i + 18) {
      const line = rows[j]!;
      if (itemCode(line) || HEADER_WORDS.test(line)) break;
      const moneyHits = [...line.matchAll(/([\d,]+\.\d{2})/g)].map((m) => cleanMoney(m[1] ?? ""));
      if (moneyHits.length > 0) {
        moneys.push(...moneyHits);
        j++;
        continue;
      }
      if (/^THB$/i.test(line)) {
        j++;
        continue;
      }
      break;
    }

    const amount = moneys.at(-1) ?? "0";
    const unitPrice = moneys.length >= 2 ? moneys.at(-2)! : amount;
    const quantity = qtyCandidates.at(-1) ?? "1";
    const name = nameParts.join(" ").replace(/\s+/g, " ").trim() || sku;
    if (cleanMoney(amount) === "0") {
      i = j - 1;
      continue;
    }
    lines.push({
      rowId: `en-${lines.length + 1}`,
      name,
      sku,
      quantity,
      unit: "ชิ้น",
      unitPrice,
      amount,
      freeQuantity: "0",
      isFreeGift: false,
    });
    i = j - 1;
  }

  return lines;
}