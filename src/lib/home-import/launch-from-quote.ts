import { isUnknownSupplierName } from "@/constants/supplier-display";
import { lineItemDisplayFromParts } from "@/lib/line-item-display";
import { todayIsoDate } from "@/lib/dates";
import { contactPersonOnly } from "@/lib/parties/seller-from-draft";
import type { PoLaunch } from "@/lib/po/types";
import { parsePurchaseQty, type QuoteView } from "@/lib/home-import/quote-view";
import { quotePurchaseState } from "@/lib/home-import/purchase-state";

export function referenceDocsForGroup(quotes: QuoteView[]): PoLaunch["referenceDocs"] {
  return quotes.map((row) => ({
    id: row.id,
    fileName: row.fileName,
    mimeType: row.mimeType,
    docNumber: row.docNumber,
    seller: row.seller,
    docType: row.docType,
    driveFileId: row.driveFileId,
  }));
}

export function launchFromQuote(
  quote: QuoteView,
  ids: string[],
  qtyMap: Record<string, string>,
  purchasedItemIdsByDoc: Record<string, string[]>,
  referenceDocs: PoLaunch["referenceDocs"],
): PoLaunch {
  const picked = new Set(ids);
  const sourceQtyByRowId: Record<string, string> = {};
  for (const line of quote.lines) {
    if (!line.rowId) continue;
    sourceQtyByRowId[line.rowId] = line.quantity.trim() || "1";
  }
  const lines = quote.lines
    .filter((line) => picked.has(line.rowId) && parsePurchaseQty(qtyMap[line.rowId] ?? line.quantity) > 0)
    .map((line) => {
      const display = lineItemDisplayFromParts(line.name, line.sku, line.spec);
      const detail = display.secondary.trim() || line.spec.trim();
      return {
        id: line.rowId,
        description: display.primary,
        itemDetail: detail,
        quantity: qtyMap[line.rowId] ?? line.quantity,
        unit: line.unit,
        unitPrice: line.unitPrice,
        discount: line.discount || "0",
      };
    });
  return {
    lockLines: true,
    lockSeller: false,
    docDate: todayIsoDate(),
    includeVat: true,
    billDiscount: lines.length === quote.lines.length ? quote.billDiscount || "0" : "0",
    sellerName: isUnknownSupplierName(quote.seller) ? "" : quote.seller,
    sellerAddress: quote.sellerAddress,
    sellerTaxId: quote.sellerTaxId,
    sellerPhone: quote.sellerPhone,
    sellerMobile: quote.sellerMobile,
    sellerEmail: quote.sellerEmail,
    sellerContact: contactPersonOnly(quote.sellerContact),
    driveFileId: quote.driveFileId,
    sourceDocId: quote.docId,
    quoteNumber: quote.docNumber,
    queueId: quote.id,
    sourceLineIds: quote.lines.map((line) => line.rowId).filter(Boolean),
    sourceQtyByRowId,
    purchaseState: quotePurchaseState(quote, purchasedItemIdsByDoc),
    referenceDocs,
    customerReferenceNo: quote.referenceNo?.trim() ?? "",
    lines,
  };
}