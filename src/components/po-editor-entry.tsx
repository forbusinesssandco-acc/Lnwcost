"use client";

import { PoForm, type IssuedDocEditorHostProps } from "@/components/po-editor";
import type { SalesDocEditorMode } from "@/lib/po/sales-doc-mode";
import type { PoLaunch } from "@/lib/po/types";

function salesDocFormKey(mode: SalesDocEditorMode, launch: PoLaunch): string {
  return `${mode}:${launch.docDate}:${launch.sellerName}:${launch.lines.map((line) => line.id).join(",")}`;
}

/** Single mount path for PO, PQT, ใบกำกับ, ใบส่งของ, ใบแจ้งหนี้, ใบวางบิล, ใบเสร็จ — perf + overlay host props shared. */
export function SalesDocEditor({
  mode,
  launch,
  onClose,
  onOrdered,
  ...hostProps
}: {
  mode: SalesDocEditorMode;
  launch: PoLaunch;
  onClose: () => void;
  onOrdered?: () => void;
} & IssuedDocEditorHostProps) {
  return (
    <PoForm
      key={salesDocFormKey(mode, launch)}
      mode={mode}
      launch={launch}
      onClose={onClose}
      onOrdered={onOrdered}
      {...hostProps}
    />
  );
}

export function PoEditor({
  launch,
  onClose,
  onOrdered,
  ...hostProps
}: {
  launch: PoLaunch | null;
  onClose: () => void;
  onOrdered?: () => void;
} & IssuedDocEditorHostProps) {
  if (!launch) return null;
  return (
    <SalesDocEditor mode="po" launch={launch} onClose={onClose} onOrdered={onOrdered} {...hostProps} />
  );
}

export function QuoteEditor({
  launch,
  onClose,
  ...hostProps
}: {
  launch: PoLaunch | null;
  onClose: () => void;
} & IssuedDocEditorHostProps) {
  if (!launch) return null;
  return <SalesDocEditor mode="quote" launch={launch} onClose={onClose} {...hostProps} />;
}

function salesBillingEditor(
  mode: SalesDocEditorMode,
  launch: PoLaunch | null,
  onClose: () => void,
  hostProps: IssuedDocEditorHostProps,
) {
  if (!launch) return null;
  return <SalesDocEditor mode={mode} launch={launch} onClose={onClose} {...hostProps} />;
}

export function TaxInvoiceEditor(
  props: { launch: PoLaunch | null; onClose: () => void } & IssuedDocEditorHostProps,
) {
  const { launch, onClose, ...hostProps } = props;
  return salesBillingEditor("tax-invoice", launch, onClose, hostProps);
}

export function DeliveryNoteEditor(
  props: { launch: PoLaunch | null; onClose: () => void } & IssuedDocEditorHostProps,
) {
  const { launch, onClose, ...hostProps } = props;
  return salesBillingEditor("delivery-note", launch, onClose, hostProps);
}

export function InvoiceEditor(
  props: { launch: PoLaunch | null; onClose: () => void } & IssuedDocEditorHostProps,
) {
  const { launch, onClose, ...hostProps } = props;
  return salesBillingEditor("invoice", launch, onClose, hostProps);
}

export function BillingNoteEditor(
  props: { launch: PoLaunch | null; onClose: () => void } & IssuedDocEditorHostProps,
) {
  const { launch, onClose, ...hostProps } = props;
  return salesBillingEditor("billing", launch, onClose, hostProps);
}

export function ReceiptEditor(
  props: { launch: PoLaunch | null; onClose: () => void } & IssuedDocEditorHostProps,
) {
  const { launch, onClose, ...hostProps } = props;
  return salesBillingEditor("receipt", launch, onClose, hostProps);
}
