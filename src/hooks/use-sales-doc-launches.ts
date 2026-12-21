"use client";

import { useCallback, useState } from "react";
import { prefetchSalesDocEditors } from "@/components/home-sales-doc-host";
import type { SalesDocEditorMode } from "@/lib/po/sales-doc-mode";
import type { PoLaunch } from "@/lib/po/types";

export function useSalesDocLaunches() {
  const [poLaunch, setPoLaunch] = useState<PoLaunch | null>(null);
  const [quoteLaunch, setQuoteLaunch] = useState<PoLaunch | null>(null);
  const [taxInvoiceLaunch, setTaxInvoiceLaunch] = useState<PoLaunch | null>(null);
  const [deliveryNoteLaunch, setDeliveryNoteLaunch] = useState<PoLaunch | null>(null);
  const [invoiceLaunch, setInvoiceLaunch] = useState<PoLaunch | null>(null);
  const [billingLaunch, setBillingLaunch] = useState<PoLaunch | null>(null);
  const [receiptLaunch, setReceiptLaunch] = useState<PoLaunch | null>(null);

  const closeAll = useCallback(() => {
    setPoLaunch(null);
    setQuoteLaunch(null);
    setTaxInvoiceLaunch(null);
    setDeliveryNoteLaunch(null);
    setInvoiceLaunch(null);
    setBillingLaunch(null);
    setReceiptLaunch(null);
  }, []);

  const open = useCallback(
    (mode: SalesDocEditorMode, launch: PoLaunch) => {
      prefetchSalesDocEditors();
      closeAll();
      if (mode === "quote") setQuoteLaunch(launch);
      else if (mode === "tax-invoice") setTaxInvoiceLaunch(launch);
      else if (mode === "delivery-note") setDeliveryNoteLaunch(launch);
      else if (mode === "invoice") setInvoiceLaunch(launch);
      else if (mode === "billing") setBillingLaunch(launch);
      else if (mode === "receipt") setReceiptLaunch(launch);
      else setPoLaunch(launch);
    },
    [closeAll],
  );

  return {
    poLaunch,
    quoteLaunch,
    taxInvoiceLaunch,
    deliveryNoteLaunch,
    invoiceLaunch,
    billingLaunch,
    receiptLaunch,
    setPoLaunch,
    setQuoteLaunch,
    setTaxInvoiceLaunch,
    setDeliveryNoteLaunch,
    setInvoiceLaunch,
    setBillingLaunch,
    setReceiptLaunch,
    closeAll,
    open,
  };
}
