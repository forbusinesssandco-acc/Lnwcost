import { isUnknownSupplierName } from "@/constants/supplier-display";
import { lineItemDisplayFromParts } from "@/lib/line-item-display";
import { todayIsoDate } from "@/lib/dates";
import { formatPartyPhoneDisplay } from "@/lib/parties/format-phones";
import { contactPersonOnly } from "@/lib/parties/seller-from-draft";
import { branchFieldsForForm, foldBranchNameIntoBranch, parseBranchFromText } from "@/lib/party-branch";
import { formatThaiPhone } from "@/lib/format/thai-phone";
import type { PoLaunch } from "@/lib/po/types";
import { parsePurchaseQty, type QuoteView } from "@/lib/home-import/quote-view";
import { normalizeStoredThaiAddress } from "@/lib/geo/thai-address-fields";
import { Decimal, money, tryDec, unitPrice } from "@/lib/money";
import { quotePurchaseState } from "@/lib/home-import/purchase-state";

const VAT_MULTIPLIER = new Decimal(107).div(100);

function poUnitPriceFromQuote(printed: string, vatMode: QuoteView["vatMode"]): string {
  const value = tryDec(printed.replace(/,/g, ""));
  if (!value) return printed;
  if (vatMode !== "inclusive") return money(value);
  return unitPrice(value.div(VAT_MULTIPLIER));
}

function poDiscountFromQuote(discount: string, vatMode: QuoteView["vatMode"]): string {
  const value = tryDec(discount.replace(/,/g, ""));
  if (!value) return discount.trim() || "0";
  if (vatMode !== "inclusive") return money(value);
  return money(value.div(VAT_MULTIPLIER));
}

/** ส่วนลดท้ายบิลใช้ได้เมื่อครบทุกแถวจากใบต้นทาง — ตัดเมื่อเลือกบางรายการหรือลบแถวใน PO */
export function billDiscountForIssuedLines(
  billDiscount: string,
  sourceLineIds: string[] | undefined,
  activeLineIds: string[],
): string {
  const amount = billDiscount.trim() || "0";
  if (!sourceLineIds?.length) return amount;
  const source = new Set(sourceLineIds.filter(Boolean));
  if (source.size === 0) return amount;
  const active = new Set(activeLineIds.filter(Boolean));
  if (active.size !== source.size) return "0";
  for (const id of source) {
    if (!active.has(id)) return "0";
  }
  return amount;
}

function counterpartyBranchFromQuote(quote: QuoteView): { branch: string; branchCode: string } {
  let branch = foldBranchNameIntoBranch(quote.sellerBranch, "");
  let branchCode = quote.sellerBranchCode.trim();
  if (!branch && !branchCode) {
    branch = foldBranchNameIntoBranch(quote.customerBranch, "");
    branchCode = quote.customerBranchCode.trim();
  }
  if (!branch && !branchCode) {
    const parsed = parseBranchFromText([quote.seller, quote.sellerAddress].filter(Boolean).join(" "));
    branch = parsed.branch;
    branchCode = parsed.branchCode;
  }
  return branchFieldsForForm(branch, branchCode);
}

export function referenceDocsForGroup(quotes: QuoteView[]): PoLaunch["referenceDocs"] {
  return quotes.map((row) => ({
    id: row.id,
    fileName: row.fileName,
    mimeType: row.mimeType,
    docNumber: row.docNumber,
    seller: row.seller,
    sellerBranch: row.sellerBranch,
    sellerBranchCode: row.sellerBranchCode,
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
  const { branch: counterpartyBranch, branchCode: counterpartyBranchCode } = counterpartyBranchFromQuote(quote);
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
        unitPrice: poUnitPriceFromQuote(line.printedUnitPrice || line.unitPrice, quote.vatMode),
        discount: line.discount || "0",
      };
    });
  return {
    lockLines: true,
    lockSeller: false,
    docDate: todayIsoDate(),
    includeVat: quote.vatMode !== "none",
    billDiscount: billDiscountForIssuedLines(
      poDiscountFromQuote(quote.billDiscount || "0", quote.vatMode),
      quote.lines.map((row) => row.rowId).filter(Boolean),
      lines.map((row) => row.id),
    ),
    sellerName: isUnknownSupplierName(quote.seller) ? "" : quote.seller,
    sellerAddress: normalizeStoredThaiAddress(quote.sellerAddress),
    sellerListedOffices: quote.sellerListedOffices?.map((office) => ({
      ...office,
      address: normalizeStoredThaiAddress(office.address),
    })),
    sellerTaxId: quote.sellerTaxId,
    sellerPhone: formatPartyPhoneDisplay(quote.sellerPhone),
    sellerMobile: formatThaiPhone(quote.sellerMobile ?? ""),
    sellerEmail: quote.sellerEmail,
    sellerContact: contactPersonOnly(quote.sellerContact),
    counterpartyBranch,
    counterpartyBranchCode,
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