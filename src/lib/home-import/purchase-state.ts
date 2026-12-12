import type { QuoteView } from "@/lib/home-import/quote-view";

export function quotePurchaseState(
  quote: QuoteView,
  purchasedItemIdsByDoc: Record<string, string[]>,
): "none" | "partial" | "full" {
  const bought = new Set(purchasedItemIdsByDoc[quote.docId] ?? []);
  if (bought.size === 0) return "none";
  const lineIds = quote.lines.map((line) => line.rowId).filter(Boolean);
  if (lineIds.length > 0 && lineIds.every((id) => bought.has(id))) return "full";
  return "partial";
}