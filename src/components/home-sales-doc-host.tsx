"use client";

import { useEffect, useState, type ComponentType } from "react";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import type { PoLaunch } from "@/lib/po/types";

type HomeSalesDocEditorsProps = {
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
};

const editorOverlayWidth = "mx-auto w-full max-w-[min(82rem,calc(100%-0.5rem))]";

export function prefetchSalesDocEditors() {
  void import("@/components/home-sales-doc-editors");
}

/** Prefetch + loading shell so blank-doc editors open with overlay motion before po-editor chunk finishes. */
export function HomeSalesDocHost(props: HomeSalesDocEditorsProps) {
  const open = Boolean(
    props.poLaunch ||
      props.quoteLaunch ||
      props.taxInvoiceLaunch ||
      props.deliveryNoteLaunch ||
      props.invoiceLaunch ||
      props.billingLaunch ||
      props.receiptLaunch,
  );
  const [Editors, setEditors] = useState<ComponentType<HomeSalesDocEditorsProps> | null>(null);

  useEffect(() => {
    void import("@/components/home-sales-doc-editors").then((mod) => {
      setEditors(() => mod.HomeSalesDocEditors);
    });
  }, []);

  const dismissAll = () => {
    props.onPoClose();
    props.onQuoteClose();
    props.onTaxInvoiceClose();
    props.onDeliveryNoteClose();
    props.onInvoiceClose();
    props.onBillingClose();
    props.onReceiptClose();
  };

  if (!open) return null;
  if (!Editors) {
    return (
      <DismissibleOverlay open onDismiss={dismissAll} contentClassName={editorOverlayWidth}>
        <EditorLoadingShell />
      </DismissibleOverlay>
    );
  }
  return <Editors {...props} />;
}

function EditorLoadingShell() {
  return (
    <div
      className="po-editor-shell glass-card flex max-h-[min(calc(100dvh-2rem-5.75rem-env(safe-area-inset-bottom,0px)),44rem)] min-h-[12rem] flex-col items-center justify-center rounded-3xl px-6 py-10 sm:max-h-[min(calc(100dvh-3rem),44rem)]"
      role="status"
    >
      <p className="text-sm text-muted">กำลังเปิดตัวแก้ไขเอกสาร</p>
    </div>
  );
}