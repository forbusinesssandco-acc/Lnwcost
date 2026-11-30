"use client";

import { BillingNoteEditor, PoEditor, QuoteEditor, ReceiptEditor, TaxInvoiceEditor } from "@/components/po-editor";
import type { PoLaunch } from "@/lib/po/types";

export function HomeSalesDocEditors({
  poLaunch,
  quoteLaunch,
  taxInvoiceLaunch,
  billingLaunch,
  receiptLaunch,
  onPoClose,
  onQuoteClose,
  onTaxInvoiceClose,
  onBillingClose,
  onReceiptClose,
}: {
  poLaunch: PoLaunch | null;
  quoteLaunch: PoLaunch | null;
  taxInvoiceLaunch: PoLaunch | null;
  billingLaunch: PoLaunch | null;
  receiptLaunch: PoLaunch | null;
  onPoClose: () => void;
  onQuoteClose: () => void;
  onTaxInvoiceClose: () => void;
  onBillingClose: () => void;
  onReceiptClose: () => void;
}) {
  return (
    <>
      <PoEditor launch={poLaunch} onClose={onPoClose} />
      <QuoteEditor launch={quoteLaunch} onClose={onQuoteClose} />
      <TaxInvoiceEditor launch={taxInvoiceLaunch} onClose={onTaxInvoiceClose} />
      <BillingNoteEditor launch={billingLaunch} onClose={onBillingClose} />
      <ReceiptEditor launch={receiptLaunch} onClose={onReceiptClose} />
    </>
  );
}