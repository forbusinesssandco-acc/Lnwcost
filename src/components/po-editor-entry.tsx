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
