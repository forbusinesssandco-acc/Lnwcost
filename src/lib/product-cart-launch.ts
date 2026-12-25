import { lineItemDisplayFromParts } from "@/lib/line-item-display";
import {
  blankBillingLaunch,
  blankDeliveryNoteLaunch,
  blankInvoiceLaunch,
  blankPoLaunch,
  blankQuoteLaunch,
  blankReceiptLaunch,
  blankTaxInvoiceLaunch,
} from "@/lib/po/blank";
import { newPoLine, qtyLabel } from "@/lib/po/po-launch-line";
import type { SalesDocEditorMode } from "@/lib/po/sales-doc-mode";
import type { PoLaunch } from "@/lib/po/types";
import type { ProductCartLine } from "@/lib/product-cart";
import { formatBaht } from "@/utils/format";

function blankLaunchForMode(mode: SalesDocEditorMode): PoLaunch {
  if (mode === "quote") return blankQuoteLaunch();
  if (mode === "tax-invoice") return blankTaxInvoiceLaunch();
  if (mode === "delivery-note") return blankDeliveryNoteLaunch();
  if (mode === "invoice") return blankInvoiceLaunch();
  if (mode === "billing") return blankBillingLaunch();
  if (mode === "receipt") return blankReceiptLaunch();
  return blankPoLaunch();
}

function cartLinesToPoLaunchLines(lines: ProductCartLine[]) {
  return lines.map((item) => {
    const display = lineItemDisplayFromParts(item.itemName, "", item.spec);
    const rawPrice = item.effectiveUnitPrice.trim().replace(/,/g, "");
    return newPoLine({
      description: display.primary,
      itemDetail: display.secondary,
      unit: item.standardUnit.trim(),
      unitPrice: rawPrice ? formatBaht(rawPrice) : "",
      quantity: qtyLabel(String(Math.max(1, item.quantity))),
    });
  });
}

export function buildPoLaunchFromProductCart(mode: SalesDocEditorMode, cart: ProductCartLine[]): PoLaunch {
  const supplierNames = new Set(cart.map((line) => line.supplierName.trim()).filter(Boolean));
  const sellerName = supplierNames.size === 1 ? [...supplierNames][0]! : "";
  return {
    ...blankLaunchForMode(mode),
    sellerName,
    lines: cartLinesToPoLaunchLines(cart),
  };
}

export function isSalesDocEditorMode(value: string): value is SalesDocEditorMode {
  return (
    value === "po" ||
    value === "quote" ||
    value === "tax-invoice" ||
    value === "delivery-note" ||
    value === "invoice" ||
    value === "billing" ||
    value === "receipt"
  );
}