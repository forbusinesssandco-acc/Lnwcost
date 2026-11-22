import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";
import type { Extraction } from "@/lib/ai/provider";

export function extractionFromMarkdownText(text: string): Extraction | null {
  const parsed = parseProcurementMarkdown(text);
  if (parsed.lines.length === 0) return null;
  return {
    supplierName: parsed.meta.supplierName,
    docType: parsed.meta.docType,
    docNumber: parsed.meta.docNumber,
    docDate: parsed.meta.docDate,
    vatMode: "exclusive",
    billDiscount: "0",
    statedTotal: parsed.meta.statedTotal,
    lines: parsed.lines.map((line) => ({
      name: line.name,
      quantity: line.quantity,
      unit: line.unit,
      amount: line.amount,
      freeQuantity: line.freeQuantity,
    })),
  };
}