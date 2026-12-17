"use client";

import { LucideGlyph, UiIcons } from "@/components/icons";
import { DATABASE_SHEET_TITLE } from "@/lib/sheet-title";
import type { ReactNode } from "react";

function showNamedSyncSheet(sheetName: string | undefined): sheetName is string {
  const title = sheetName?.trim();
  if (!title || title === DATABASE_SHEET_TITLE) return false;
  return true;
}

export function SyncTargetSummary({
  sheetName,
  folderName,
  showSheet = true,
  showFolder = true,
  sheetLead = "ชีต",
  folderLead = "โฟลเดอร์ Drive",
  children,
}: {
  sheetName?: string;
  folderName?: string;
  showSheet?: boolean;
  showFolder?: boolean;
  /** คำนำบรรทัดชีต — ค่าเริ่มต้นใช้กับ modal ทั่วไป */
  sheetLead?: string;
  /** คำนำบรรทัดโฟลเดอร์ */
  folderLead?: string;
  children?: ReactNode;
}) {
  return (
    <div className="sync-target-summary w-full space-y-2.5 text-start">
      {showSheet && showNamedSyncSheet(sheetName) ? (
        <p className="text-sm leading-snug">
          <span className="text-muted">{sheetLead} </span>
          <span className="text-balance break-words text-ink">{sheetName}</span>
        </p>
      ) : null}
      {showFolder && folderName ? (
        <p className="text-sm leading-snug">
          <span className="text-muted">{folderLead} </span>
          <span className="text-balance break-words text-ink">{folderName}</span>
        </p>
      ) : null}
      {children ? <div className="border-t border-[var(--line)] pt-2.5">{children}</div> : null}
    </div>
  );
}

const saveConfirmBlockClass =
  "save-confirm-target-block space-y-2.5 rounded-2xl border px-3.5 py-3 sm:px-4 sm:py-3.5";

/** ไดอะล็อกบันทึกใบจับ — แยกบล็อกชีตกับ Drive */
export function SaveCapturedConfirmLayout({
  sheetName,
  sheetDocLines,
  driveFolderName,
  driveAlsoUpload,
  onDriveAlsoUploadChange,
  driveCheckId,
  showDriveSection = true,
}: {
  sheetName: string;
  sheetDocLines: ReactNode;
  driveFolderName?: string;
  driveAlsoUpload: boolean;
  onDriveAlsoUploadChange: (checked: boolean) => void;
  driveCheckId: string;
  showDriveSection?: boolean;
}) {
  const folderLabel = driveFolderName?.trim() ?? "";

  return (
    <div className="save-confirm-targets flex w-full flex-col gap-3 text-start">
      <section
        className={`${saveConfirmBlockClass} border-[var(--line)] bg-[var(--glass-fill-subtle)]`}
        aria-labelledby={`${driveCheckId}-sheet-heading`}
      >
        <SaveConfirmSectionHeading id={`${driveCheckId}-sheet-heading`} icon={UiIcons.fileSpreadsheet} label="บันทึกข้อมูลลงชีต" />
        {showNamedSyncSheet(sheetName) ? (
          <p className="text-sm leading-snug">
            <span className="text-muted">ชีต </span>
            <span className="text-balance break-words text-ink">{sheetName}</span>
          </p>
        ) : null}
        <SaveConfirmDocList>{sheetDocLines}</SaveConfirmDocList>
      </section>

      {showDriveSection ? (
        <section
          className={`${saveConfirmBlockClass} ${
            driveAlsoUpload
              ? "border-[rgba(0,88,168,0.22)] bg-[var(--pastel-mint)]/35"
              : "border-[var(--line)] bg-white/80"
          }`}
          aria-labelledby={`${driveCheckId}-drive-heading`}
        >
          <SaveConfirmSectionHeading id={`${driveCheckId}-drive-heading`} icon={UiIcons.driveFolder} label="เก็บไฟล์ใน Google Drive" />
          <label
            htmlFor={driveCheckId}
            className="flex cursor-pointer items-start gap-3 text-start text-sm leading-relaxed text-ink"
          >
            <input
              id={driveCheckId}
              type="checkbox"
              checked={driveAlsoUpload}
              onChange={(event) => onDriveAlsoUploadChange(event.target.checked)}
              className="mt-1 size-4 shrink-0 rounded border-[var(--line)]"
            />
            <span>อัปโหลดไฟล์ต้นฉบับด้วย</span>
          </label>
          {folderLabel ? (
            <p className={`text-sm leading-snug ${driveAlsoUpload ? "text-ink" : "text-muted"}`}>
              <span className="text-muted">โฟลเดอร์ </span>
              <span className="text-balance break-words">{folderLabel}</span>
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function SaveConfirmSectionHeading({
  id,
  icon,
  label,
}: {
  id: string;
  icon: (typeof UiIcons)["fileSpreadsheet"];
  label: string;
}) {
  return (
    <div id={id} className="flex items-center gap-2">
      <LucideGlyph icon={icon} size={17} className="shrink-0 text-[var(--emerald)]" aria-hidden />
      <p className="text-xs leading-snug text-muted">{label}</p>
    </div>
  );
}

function SaveConfirmDocList({ children }: { children: ReactNode }) {
  return <div className="space-y-1 border-t border-[var(--line)]/60 pt-2">{children}</div>;
}