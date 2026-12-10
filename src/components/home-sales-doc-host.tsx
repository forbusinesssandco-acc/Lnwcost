"use client";

import { createElement, useCallback, useEffect, useState, useSyncExternalStore, type ComponentType } from "react";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { LucideGlyph, UiIcons } from "@/components/icons";
import type { PoLaunch } from "@/lib/po/types";

export type HomeSalesDocEditorsProps = {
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
  embedInHostOverlay?: boolean;
  onHostDismissBlockedChange?: (blocked: boolean) => void;
};

const editorOverlayWidth = "mx-auto w-full max-w-[min(82rem,calc(100%-0.5rem))]";

type EditorsComponent = ComponentType<HomeSalesDocEditorsProps>;

let cachedEditors: EditorsComponent | null = null;
let editorsLoad: Promise<EditorsComponent> | null = null;
const editorsListeners = new Set<() => void>();

function notifyEditorsLoaded() {
  for (const listener of editorsListeners) listener();
}

function loadEditorsModule(): Promise<EditorsComponent> {
  if (cachedEditors) return Promise.resolve(cachedEditors);
  editorsLoad ??= import("@/components/home-sales-doc-editors").then((mod) => {
    cachedEditors = mod.HomeSalesDocEditors;
    notifyEditorsLoaded();
    return cachedEditors;
  });
  return editorsLoad;
}

export function prefetchSalesDocEditors() {
  void loadEditorsModule();
}

function subscribeEditorsLoaded(onStoreChange: () => void) {
  editorsListeners.add(onStoreChange);
  return () => {
    editorsListeners.delete(onStoreChange);
  };
}

function getEditorsSnapshot() {
  return cachedEditors;
}

/** PO · PQT · ใบกำกับ · ใบส่งของ · ใบแจ้งหนี้ · ใบวางบิล · ใบเสร็จ — one overlay + prefetched chunk, no second scrim flash. */
export function HomeSalesDocHost(props: HomeSalesDocEditorsProps) {
  const {
    onPoClose,
    onQuoteClose,
    onTaxInvoiceClose,
    onDeliveryNoteClose,
    onInvoiceClose,
    onBillingClose,
    onReceiptClose,
  } = props;
  const open = Boolean(
    props.poLaunch ||
      props.quoteLaunch ||
      props.taxInvoiceLaunch ||
      props.deliveryNoteLaunch ||
      props.invoiceLaunch ||
      props.billingLaunch ||
      props.receiptLaunch,
  );
  const editors = useSyncExternalStore(subscribeEditorsLoaded, getEditorsSnapshot, () => null);
  const [hostDismissBlocked, setHostDismissBlocked] = useState(false);

  useEffect(() => {
    void loadEditorsModule();
  }, []);

  const dismissAll = useCallback(() => {
    onPoClose();
    onQuoteClose();
    onTaxInvoiceClose();
    onDeliveryNoteClose();
    onInvoiceClose();
    onBillingClose();
    onReceiptClose();
  }, [
    onPoClose,
    onQuoteClose,
    onTaxInvoiceClose,
    onDeliveryNoteClose,
    onInvoiceClose,
    onBillingClose,
    onReceiptClose,
  ]);

  if (!open) return null;

  return (
    <DismissibleOverlay
      open
      onDismiss={() => {
        if (!hostDismissBlocked) dismissAll();
      }}
      contentClassName={editorOverlayWidth}
    >
      {editors
        ? createElement(editors, {
            ...props,
            embedInHostOverlay: true,
            onHostDismissBlockedChange: setHostDismissBlocked,
          })
        : <EditorLoadingShell />}
    </DismissibleOverlay>
  );
}

function EditorLoadingShell() {
  return (
    <div
      className="po-editor-shell glass-card flex max-h-[min(calc(100dvh-2rem-5.75rem-env(safe-area-inset-bottom,0px)),44rem)] min-h-[12rem] flex-col items-center justify-center gap-3 rounded-3xl px-6 py-10 sm:max-h-[min(calc(100dvh-3rem),44rem)]"
      role="status"
    >
      <LucideGlyph icon={UiIcons.loader} size={22} className="text-muted motion-safe:animate-spin" />
      <p className="text-sm text-muted">กำลังเปิดตัวแก้ไขเอกสาร</p>
    </div>
  );
}