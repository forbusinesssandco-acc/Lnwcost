import type { DraftLine } from "@/types/procurement";

const LINE = /^(.+?)\s+(\d+(?:\.\d+)?)\s+(\S+)\s+([\d,]+(?:\.\d+)?)$/;

export function parsePdfText(text: string): { lines: DraftLine[]; warnings: string[] } {
  const lines: DraftLine[] = [];
  const warnings: string[] = [];

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const match = LINE.exec(line);
    if (!match) {
      warnings.push(`อ่านบรรทัดนี้ไม่ได้: ${line}`);
      continue;
    }
    lines.push({
      rowId: `pdf-${lines.length + 1}`,
      name: match[1]?.trim() ?? "",
      quantity: match[2] ?? "0",
      unit: match[3] ?? "หน่วย",
      amount: (match[4] ?? "0").replace(/,/g, ""),
      freeQuantity: "0",
      isFreeGift: false,
    });
  }

  return { lines, warnings };
}
