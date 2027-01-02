import type { DraftLine } from "@/types/procurement";
import type { ProcurementMeta } from "@/lib/parse/procurement-markdown";
import { normalizeThaiPartyOcr, vendorMarkdownSlice } from "@/lib/parse/document-facts";

function cleanMoney(value: string): string {
  return value.trim().replace(/,/g, "").replace(/[^\d.]/g, "") || "0";
}

const ENTITY_HINT = /(?:บริษัท|ห้างหุ้นส่วน|หจก\.?|CO\.?,?\s*LTD\.?|LIMITED)/i;
const NOT_SUPPLIER_LINE = /^(?:หมายเหต[ุ]?|วันที่|ผู้มีอำนาจ|Authorized|ผู้อนุมัติ|-|\d)/i;

function extractVisionSupplierName(text: string): string {
  const headerSlice = vendorMarkdownSlice(text);
  const headerThai = headerSlice.match(
    /(?:^|\n)\s*((?:บริษัท|ห้างหุ้นส่วน(?:จำกัด)?|หจก\.?)\s+[^\n]+?(?:จำกัด|LIMITED|CO\.?,?\s*LTD\.?))/i,
  )?.[1]?.trim();
  if (headerThai) return normalizeThaiPartyOcr(headerThai);

  const forBlock = text.match(/ในนาม\s*\/?\s*For\s*\r?\n([\s\S]{0,400})/i)?.[1] ?? "";
  for (const line of forBlock.split(/\r?\n/).slice(0, 6)) {
    const trimmed = line.trim();
    if (!trimmed || NOT_SUPPLIER_LINE.test(trimmed)) continue;
    if (ENTITY_HINT.test(trimmed)) {
      return /[ก-๙]/.test(trimmed) ? normalizeThaiPartyOcr(trimmed) : trimmed.replace(/\s+/g, " ");
    }
  }

  const anyThai = text.match(/(?:^|\n)(บริษัท\s+[^\n]+จำกัด)/)?.[1]?.trim();
  if (anyThai) return normalizeThaiPartyOcr(anyThai);

  return text.includes("K.K.INTERNATIONAL") ? "บริษัท เค.เค.อินเตอร์เนชั่นแนล จำกัด" : "";
}

const SPEC_STOP_LINE =
  /^(?:-|ตัวอักษร|AMOUNT|VAT|TOTAL|รวมมูลค่า|รวมทั้งสิ้น|บาท\s*\/|กำหนด|การรับประกัน|หมายเหต|ในนาม|ผู้อนุมัติ|\d+$)/i;

export function parseVisionBlockQuotation(text: string): { lines: DraftLine[]; meta: Partial<ProcurementMeta> } {
  const rows = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const meta: Partial<ProcurementMeta> = {
    docType: /quotation|ใบเสนอราคา/i.test(text) ? "quote" : "bill",
  };

  meta.supplierName = extractVisionSupplierName(text);

  meta.docNumber =
    text.match(/\b(QU\d+\/\d+)\b/i)?.[1] ??
    text.match(/\b(QO|QT|INV)[-/]?\d{4,}\b/i)?.[0]?.replace(/\s+/g, "") ??
    "";

  const totalTriple = text.match(
    /(?:VAT|ภาษีมูลค่าเพิ่ม)[\s\S]*?\n([\d,]+\.\d{2})\s*\n([\d,]+\.\d{2})\s*\n([\d,]+\.\d{2})(?!\d)/i,
  );
  const labeledTotal = text.match(/(?:TOTAL\s*)?รวมทั้งส[ิ้ั]*น\s*(?:\r?\n\s*)?([\d,]+\.\d{2})(?!\d)/i)?.[1];
  if (totalTriple?.[3]) meta.statedTotal = cleanMoney(totalTriple[3]);
  else if (labeledTotal) meta.statedTotal = cleanMoney(labeledTotal);
  else {
    const last = [...text.matchAll(/(?<!\d)([\d,]+\.\d{2})(?!\d)/g)]
      .map((match) => cleanMoney(match[1] ?? "0"))
      .at(-1);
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
    let unitPrice = "";
    let amount = "0";
    let moneyEnd = j;
    for (; j < rows.length && j < i + 20; j++) {
      const row = rows[j]!;
      const qtyMatch = row.match(/^(\d+(?:\.\d+)?)\s+([A-Za-zก-๙.]+)\.?$/);
      if (qtyMatch) {
        quantity = qtyMatch[1]!;
        unit = qtyMatch[2]!.replace(/\.$/, "") || "ชิ้น";
        const money: { value: string; index: number }[] = [];
        for (let k = j + 1; k < Math.min(rows.length, j + 9); k++) {
          if (/^[\d,]+\.\d{2}$/.test(rows[k]!)) money.push({ value: rows[k]!, index: k });
        }
        amount = cleanMoney(money.at(-1)?.value ?? money[0]?.value ?? "0");
        if (money.length >= 2) unitPrice = cleanMoney(money[0]!.value);
        else if (money.length === 1 && quantity === "1") unitPrice = amount;
        moneyEnd = money.at(-1)?.index ?? j;
        break;
      }
    }

    const name = nameParts.join(" ").replace(/\s+/g, " ").trim();
    if (!name || amount === "0") continue;

    let sku = "";
    const specLines: string[] = [];
    for (let s = moneyEnd + 1; s < Math.min(rows.length, moneyEnd + 24); s++) {
      const detail = rows[s]!;
      if (SPEC_STOP_LINE.test(detail)) break;
      if (/^[\d,]+\.\d{2}$/.test(detail)) continue;
      if (!sku) {
        const codeHit = detail.match(/^CODE\s*[:：]\s*([^/\n]+)/i)?.[1]?.trim();
        if (codeHit) sku = codeHit;
      }
      if (/^[A-Za-zก-๙0-9][A-Za-zก-๙0-9\s._/-]{1,40}\s*[:：]\s*\S/.test(detail)) {
        specLines.push(detail.replace(/\s+/g, " "));
      }
    }
    const spec = specLines.join(" · ").slice(0, 500);

    lines.push({
      rowId: `vision-${lines.length + 1}`,
      name,
      ...(sku ? { sku } : {}),
      quantity,
      unit,
      ...(unitPrice ? { unitPrice } : {}),
      amount,
      ...(spec ? { spec } : {}),
      freeQuantity: "0",
      isFreeGift: false,
    });
  }

  return { lines, meta };
}