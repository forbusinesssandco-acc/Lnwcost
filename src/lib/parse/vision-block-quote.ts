import type { DraftLine } from "@/types/procurement";
import type { ProcurementMeta } from "@/lib/parse/procurement-markdown";

function cleanMoney(value: string): string {
  return value.trim().replace(/,/g, "").replace(/[^\d.]/g, "") || "0";
}

export function parseVisionBlockQuotation(text: string): { lines: DraftLine[]; meta: Partial<ProcurementMeta> } {
  const rows = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const meta: Partial<ProcurementMeta> = {
    docType: /quotation|ใบเสนอราคา/i.test(text) ? "quote" : "bill",
  };

  meta.supplierName =
    text.match(/ในนาม\s*\/?\s*For\s*\r?\n\s*([^\n]+)/i)?.[1]?.trim() ??
    text.match(/(?:^|\n)(บริษัท\s+[^\n]+จำกัด)/)?.[1]?.trim() ??
    (text.includes("K.K.INTERNATIONAL") ? "บริษัท เค.เค.อินเตอร์เนชั่นแนล จำกัด" : "");

  meta.docNumber =
    text.match(/\b(QU\d+\/\d+)\b/i)?.[1] ??
    text.match(/\b(QO|QT|INV)[-/]?\d{4,}\b/i)?.[0]?.replace(/\s+/g, "") ??
    "";

  const totalTriple = text.match(
    /(?:VAT|ภาษีมูลค่าเพิ่ม)[\s\S]*?\n([\d,]+\.\d{2})\s*\n([\d,]+\.\d{2})\s*\n([\d,]+\.\d{2})/i,
  );
  if (totalTriple?.[3]) meta.statedTotal = cleanMoney(totalTriple[3]);
  else {
    const last = [...text.matchAll(/([\d,]+\.\d{2})/g)].map((match) => cleanMoney(match[1] ?? "0")).at(-1);
    if (last) meta.statedTotal = last;
  }

  const lines: DraftLine[] = [];
  for (let i = 0; i < rows.length; i++) {
    if (!/^\d+$/.test(rows[i] ?? "")) continue;
    const rowNo = Number.parseInt(rows[i]!, 10);
    if (rowNo < 1 || rowNo > 200) continue;

    const nameParts: string[] = [];
    let j = i + 1;
    while (j < rows.length && j < i + 12) {
      const row = rows[j]!;
      if (/^(AMOUNT|จํานวนเงิน|QUANTITY|UNIT PRICE|DESCRIPTION|รายการ)/i.test(row)) {
        j++;
        continue;
      }
      if (/^\d+(?:\.\d+)?\s+[A-Za-zก-๙.]+$/.test(row)) break;
      if (/^[\d,]+\.\d{2}$/.test(row)) break;
      if (/^\d+$/.test(row)) break;
      if (row.length > 2 && !/^[A-Z]{2,}$/.test(row)) nameParts.push(row);
      j++;
    }

    let quantity = "1";
    let unit = "ชุด";
    let amount = "0";
    for (; j < rows.length && j < i + 20; j++) {
      const row = rows[j]!;
      const qtyMatch = row.match(/^(\d+(?:\.\d+)?)\s+([A-Za-zก-๙.]+)\.?$/);
      if (qtyMatch) {
        quantity = qtyMatch[1]!;
        unit = qtyMatch[2]!.replace(/\.$/, "") || "ชิ้น";
        const money = rows.slice(j + 1, j + 8).filter((cell) => /^[\d,]+\.\d{2}$/.test(cell));
        amount = cleanMoney(money.at(-1) ?? money[0] ?? "0");
        break;
      }
    }

    const name = nameParts.join(" ").replace(/\s+/g, " ").trim();
    if (!name || amount === "0") continue;
    lines.push({
      rowId: `vision-${lines.length + 1}`,
      name,
      quantity,
      unit,
      amount,
      freeQuantity: "0",
      isFreeGift: false,
    });
  }

  return { lines, meta };
}