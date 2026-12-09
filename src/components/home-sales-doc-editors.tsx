"use client";

import {
  BillingNoteEditor,
  DeliveryNoteEditor,
  InvoiceEditor,
  PoEditor,
  QuoteEditor,
  ReceiptEditor,
  TaxInvoiceEditor,
} from "@/components/po-editor";
import type { PoLaunch } from "@/lib/po/types";

export function HomeSalesDocEditors({
  poLaunch,
  quoteLaunch,
  taxInvoiceLaunch,
  deliveryNoteLaunch,
  invoiceLaunch,
  billingLaunch,
  receiptLaunch,
  onPoClose,
  onQuoteClose,
  onTaxInvoiceClose,
  onDeliveryNoteClose,
  onInvoiceClose,
  onBillingClose,
  onReceiptClose,
  onPoOrdered,
}: {
  poLaunch: PoLaunch | null;
  quoteLaunch: PoLaunch | null;
  taxInvoiceLaunch: PoLaunch | null;
  deliveryNoteLaunch: PoLaunch | null;
  invoiceLaunch: PoLaunch | null;
  billingLaunch: PoLaunch | null;
  receiptLaunch: PoLaunch | null;
  onPoClose: () => void;
  onQuoteClose: () => void;
  onTaxInvoiceClose: () => void;
  onDeliveryNoteClose: () => void;
  onInvoiceClose: () => void;
  onBillingClose: () => void;
  onReceiptClose: () => void;
  onPoOrdered?: () => void;
}) {
  return (
    <>
      <PoEditor launch={poLaunch} onClose={onPoClose} onOrdered={onPoOrdered} />
      <QuoteEditor launch={quoteLaunch} onClose={onQuoteClose} />
      <TaxInvoiceEditor launch={taxInvoiceLaunch} onClose={onTaxInvoiceClose} />
      <DeliveryNoteEditor launch={deliveryNoteLaunch} onClose={onDeliveryNoteClose} />
      <InvoiceEditor launch={invoiceLaunch} onClose={onInvoiceClose} />
      <BillingNoteEditor launch={billingLaunch} onClose={onBillingClose} />
      <ReceiptEditor launch={receiptLaunch} onClose={onReceiptClose} />
    </>
  );
}