import { draftToPricing } from "@/lib/draft";
import { displaySellerName, resolveSellerParty } from "@/lib/parties/seller-from-draft";
import { detachOwnCompany, type CompanyIdentity } from "@/lib/companies/own-party";
import { priceBill } from "@/lib/pricing-engine";
import { quickCompareArchiveTotal, quickComparePreVatFromGross } from "@/lib/quick-compare";
import { QUICK_COMPARE_ARCHIVE_NOTE_WITH_VAT } from "@/lib/quick-compare-notes";
import { queuePreviewBlob, type QueueRecord } from "@/lib/offline/db";
import { tryDec, money } from "@/lib/money";
import { formatBaht } from "@/utils/format";
import { parseQtyNumber } from "@/utils/format";
import { vatModeFromAmounts } from "@/lib/parse/vat-mode";
import { normalizeStoredThaiAddress } from "@/lib/geo/thai-address-fields";
import type { ListedPartyOffice } from "@/lib/party-branch";
import type { VatMode } from "@/types/procurement";

export type QuoteView = {
  id: string;
  docId: string;
  docType: "quote" | "bill";
  seller: string;
  sellerAddress: string;
  sellerTaxId: string;
  sellerPhone: string;
  sellerMobile: string;
  sellerEmail: string;
  sellerContact: string;
  sellerBranch: string;
  sellerBranchCode: string;
  sellerListedOffices?: ListedPartyOffice[];
  customerBranch: string;
  customerBranchCode: string;
  billDiscount: string;
  vatMode: VatMode;
  docNumber: string;
  referenceNo: string;
  note: string;
  fileName: string;
  driveUrl?: string;
  driveFileId?: string;
  mimeType: string;
  blob?: Blob;
  lines: {
    rowId: string;
    name: string;
    sku: string;
    spec: string;
    quantity: string;
    unit: string;
    lineAmount: string;
    unitPrice: string;
    printedUnitPrice: string;
    discount: string;
  }[];
  total: number;
  totalLabel: string;
  compareAmountHint?: string;
};

export function parsePurchaseQty(value: string): number {
  return parseQtyNumber(value);
}

export function lineQuantity(quote: QuoteView): number | null {
  if (quote.lines.length !== 1) return null;
  const qty = Number.parseFloat(quote.lines[0]!.quantity.replace(/,/g, ""));
  return Number.isFinite(qty) && qty > 0 ? qty : null;
}

export function ranksByUnitPrice(quotes: QuoteView[]): boolean {
  const priced = quotes.filter((quote) => quote.total > 0);
  return priced.length > 0 && priced.every((quote) => lineQuantity(quote) != null);
}

export function compareValue(quote: QuoteView, byUnit: boolean): number {
  if (!byUnit) return quote.total;
  const qty = lineQuantity(quote);
  if (qty == null || qty <= 0) return quote.total;
  return quote.total / qty;
}

export function queueRecordToQuoteView(item: QueueRecord, companies: CompanyIdentity[]): QuoteView {
  const detached = detachOwnCompany(item.draft, companies);
  const lineSum = detached.lines.reduce((sum, line) => sum + (Number.parseFloat(line.amount || "0") || 0), 0);
  const vatMode = vatModeFromAmounts(
    lineSum,
    Number.parseFloat(detached.statedTotal || "0") || 0,
    Number.parseFloat(detached.billDiscount || "0") || 0,
    detached.vatMode,
  );
  const pricing = priceBill({ ...draftToPricing(detached), vatMode });
  const archiveTotal = quickCompareArchiveTotal(item.draft);
  const archiveDec = archiveTotal ? tryDec(archiveTotal.replace(/,/g, "")) : null;
  const printedTotal =
    item.draft.note.startsWith("อ่าน") ? tryDec(item.draft.statedTotal.replace(/,/g, "")) : null;
  const displayTotal = archiveDec
    ? money(archiveDec)
    : printedTotal && printedTotal.gt(0)
      ? money(printedTotal)
      : pricing.calculatedTotal;
  const displayAmount = archiveDec ? displayTotal : pricing.calculatedTotal;
  let compareAmountHint: string | undefined;
  let archiveTotalLabel = formatBaht(displayTotal);
  let archiveCompareTotal = archiveDec?.toNumber() ?? 0;
  if (archiveDec && item.draft.note === QUICK_COMPARE_ARCHIVE_NOTE_WITH_VAT) {
    const preFromRef = tryDec((item.draft.referenceNo ?? "").replace(/,/g, ""));
    const preRaw =
      preFromRef && preFromRef.gt(0)
        ? money(preFromRef)
        : quickComparePreVatFromGross(item.draft.statedTotal);
    const preVat = preRaw ? tryDec(preRaw.replace(/,/g, "")) : null;
    if (preVat && preVat.gt(0)) {
      archiveCompareTotal = preVat.toNumber();
      archiveTotalLabel = formatBaht(money(preVat));
      if (!archiveDec.eq(preVat)) {
        compareAmountHint = `รวม VAT ${formatBaht(displayTotal)}`;
      }
    }
  }
  const party = resolveSellerParty(detached, item.fileName, companies);
  return {
    id: item.id,
    docId: item.draft.docId,
    docType: item.draft.docType === "bill" ? "bill" : "quote",
    seller: displaySellerName(party),
    sellerAddress: normalizeStoredThaiAddress(party.address),
    sellerTaxId: party.taxId,
    sellerPhone: party.phone,
    sellerMobile: party.phoneAlt,
    sellerEmail: detached.sellerEmail?.trim() || detached.customerEmail?.trim() || "",
    sellerContact: party.contact,
    sellerBranch: detached.sellerBranch?.trim() ?? "",
    sellerBranchCode: detached.sellerBranchCode?.trim() ?? "",
    sellerListedOffices:
      item.draft.sellerListedOffices && item.draft.sellerListedOffices.length > 0
        ? item.draft.sellerListedOffices.map((office) => ({
            ...office,
            address: normalizeStoredThaiAddress(office.address),
          }))
        : undefined,
    customerBranch: detached.customerBranch?.trim() ?? "",
    customerBranchCode: detached.customerBranchCode?.trim() ?? "",
    billDiscount: item.draft.billDiscount?.trim() || "0",
    vatMode,
    docNumber: item.draft.docNumber.trim(),
    referenceNo: item.draft.referenceNo?.trim() ?? "",
    note: item.draft.note,
    fileName: item.fileName,
    driveUrl: item.driveUrl,
    driveFileId: item.driveFileId,
    mimeType: item.mimeType,
    blob: queuePreviewBlob(item),
    lines: pricing.lines.map((line) => {
      const source = item.draft.lines.find((draftLine) => draftLine.rowId === line.rowId);
      return {
        rowId: line.rowId,
        name: line.name,
        sku: source?.sku?.trim() ?? "",
        spec: source?.spec?.trim() ?? "",
        quantity: line.originalQuantity,
        unit: line.originalUnit,
        lineAmount: archiveDec ? formatBaht(displayAmount) : formatBaht(line.lineAmount),
        unitPrice: formatBaht(line.effectiveUnitPrice),
        printedUnitPrice:
          source?.unitPrice?.trim() ||
          (Number.parseFloat(line.originalQuantity) > 0
            ? money((tryDec(line.lineAmount) ?? tryDec("0")!).div(line.originalQuantity))
            : line.effectiveUnitPrice),
        discount: source?.lineDiscount?.trim() || "0",
      };
    }),
    total: archiveDec
      ? archiveCompareTotal
      : printedTotal && printedTotal.gt(0)
        ? printedTotal.toNumber()
        : Number.parseFloat(pricing.calculatedTotal) || 0,
    totalLabel: archiveDec ? archiveTotalLabel : formatBaht(displayTotal),
    compareAmountHint,
  };
}

export function sameQuoteSnapshot(left: QuoteView[], right: QuoteView[]): boolean {
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i++) {
    const a = left[i]!;
    const b = right[i]!;
    if (a.id !== b.id || a.seller !== b.seller || a.totalLabel !== b.totalLabel || a.lines.length !== b.lines.length) {
      return false;
    }
  }
  return true;
}

export function withoutZeroFraction(value: string): string {
  return value.replace(/\.0+$/, "");
}

export function formatSaveVsBaseline(best: number, baseline: number): { pct: string; amount: string } | null {
  if (!(baseline > best)) return null;
  const pct = (((baseline - best) / baseline) * 100).toFixed(2).replace(/\.?0+$/, "");
  const amount = withoutZeroFraction(formatBaht(String(Math.round((baseline - best) * 100) / 100)));
  return { pct, amount };
}