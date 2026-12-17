"use client";

import { SalesDocEditor } from "@/components/po-editor-entry";
import type { HomeSalesDocEditorsProps } from "@/components/home-sales-doc-host";
import type { SalesDocEditorMode } from "@/lib/po/sales-doc-mode";
import type { PoLaunch } from "@/lib/po/types";

function activeSalesDocSession(
  props: HomeSalesDocEditorsProps,
): {
  mode: SalesDocEditorMode;
  launch: PoLaunch;
  onClose: () => void;
  onOrdered?: () => void;
} | null {
  if (props.poLaunch) {
    return { mode: "po", launch: props.poLaunch, onClose: props.onPoClose, onOrdered: props.onPoOrdered };
  }
  if (props.quoteLaunch) {
    return { mode: "quote", launch: props.quoteLaunch, onClose: props.onQuoteClose };
  }
  if (props.taxInvoiceLaunch) {
    return { mode: "tax-invoice", launch: props.taxInvoiceLaunch, onClose: props.onTaxInvoiceClose };
  }
  if (props.deliveryNoteLaunch) {
    return { mode: "delivery-note", launch: props.deliveryNoteLaunch, onClose: props.onDeliveryNoteClose };
  }
  if (props.invoiceLaunch) {
    return { mode: "invoice", launch: props.invoiceLaunch, onClose: props.onInvoiceClose };
  }
  if (props.billingLaunch) {
    return { mode: "billing", launch: props.billingLaunch, onClose: props.onBillingClose };
  }
  if (props.receiptLaunch) {
    return { mode: "receipt", launch: props.receiptLaunch, onClose: props.onReceiptClose };
  }
  return null;
}

/** Renders exactly one issued-doc editor (all kinds share PoForm + host overlay). */
export function HomeSalesDocEditors(props: HomeSalesDocEditorsProps) {
  const session = activeSalesDocSession(props);
  if (!session) return null;
  return (
    <SalesDocEditor
      mode={session.mode}
      launch={session.launch}
      onClose={session.onClose}
      onOrdered={session.onOrdered}
      embedInHostOverlay={props.embedInHostOverlay}
      onHostDismissBlockedChange={props.onHostDismissBlockedChange}
    />
  );
}