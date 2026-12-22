"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { REQUIRED_TABS } from "@/constants/sheets";
import { DATABASE_SHEET_TITLE } from "@/lib/sheet-title";

/** ก่อนสั่งซื้อ/สร้างเอกสารใดๆ เมื่อยังไม่มีชีต — ใช้ร่วมทุกชนิดใบใน PoForm */
export function SheetBootstrapConfirm({
  open,
  pending,
  nextStepDescription,
  onDismiss,
  onConfirm,
}: {
  open: boolean;
  pending?: boolean;
  /** ประโยคหลังสร้างชีต เช่น สร้างใบเสนอราคา … */
  nextStepDescription: string;
  onDismiss: () => void;
  onConfirm: () => void;
}) {
  return (
    <ConfirmDialog
      open={open}
      onDismiss={onDismiss}
      title="สร้างชีตใหม่?"
      description={
        <div className="space-y-2.5 text-start text-sm">
          <p className="text-ink">ยังไม่ได้เชื่อม Google Sheet กับบัญชีนี้</p>
          <p className="text-muted">
            ระบบจะสร้างชีต{" "}
            <span className="text-ink">{DATABASE_SHEET_TITLE}</span> ใน Google Drive ของคุณ (ถ้าชื่อซ้ำจะต่อท้าย
            เลข) พร้อมหัวคอลัมน์ครบ {REQUIRED_TABS.length} แท็บ
          </p>
          <p className="border-t border-[var(--line)] pt-2.5 text-muted">{nextStepDescription}</p>
        </div>
      }
      descriptionClassName="w-full max-w-none"
      wide
      confirmLabel={pending ? "กำลังสร้างชีต…" : "สร้างชีตและดำเนินการต่อ"}
      pending={pending}
      onConfirm={onConfirm}
    />
  );
}