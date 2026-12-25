"use client";

import { LucideGlyph, UiIcons } from "@/components/icons";
import { TAB_LABEL_TH } from "@/constants/sheet-labels";
import { TAB_NAMES } from "@/constants/sheets";
import { SUPPLIER_LABEL } from "@/constants/supplier-display";
import type { CapturedSaveDocOutcome } from "@/lib/home-import/save-to-sheet";
import type { UnsyncSupplierScope } from "@/lib/sheets/unsync-scope-display";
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

function UnsyncScopeRow({
  icon,
  iconLabel,
  text,
}: {
  icon: (typeof UiIcons)["fileSpreadsheet"];
  iconLabel: string;
  text: string;
}) {
  return (
    <div className="flex items-start gap-2 text-sm leading-snug">
      <span className="inline-flex shrink-0 pt-0.5" title={iconLabel}>
        <LucideGlyph icon={icon} size={17} className="text-[var(--emerald)]" aria-hidden />
        <span className="sr-only">{iconLabel}</span>
      </span>
      <span className="text-balance break-words text-ink">{text}</span>
    </div>
  );
}

function capturedDocLabel(scope: UnsyncSupplierScope["captured"]): string | null {
  const parts: string[] = [];
  if (scope.quotes > 0) parts.push(`ใบเสนอราคา ${scope.quotes} ใบ`);
  if (scope.bills > 0) parts.push(`บิล ${scope.bills} ใบ`);
  if (parts.length === 0) return null;
  return `จับจากไฟล์ · ${parts.join(" · ")}`;
}

/** ยืนยันลบข้อมูลในชีต — แยกแหล่งที่มา (ตั้งค่า vs จับไฟล์) */
export function UnsyncOwnedDocsConfirmBody({
  sheetName,
  scope,
  driveFileNames,
}: {
  sheetName: string;
  scope: UnsyncSupplierScope;
  driveFileNames: string[];
}) {
  const sheetTitle = sheetName.trim() || DATABASE_SHEET_TITLE;
  const capturedDocs = capturedDocLabel(scope.captured);
  const lineTab = TAB_LABEL_TH[TAB_NAMES.lines] ?? "รายการในบิล";
  const supplierTab = TAB_LABEL_TH[TAB_NAMES.suppliers] ?? "ซัพพลายเออร์";

  return (
    <div className="unsync-owned-scope w-full space-y-2.5 text-start">
      <UnsyncScopeRow icon={UiIcons.fileSpreadsheet} iconLabel="ชีต" text={sheetTitle} />
      {scope.settingsImport.documents > 0 ? (
        <UnsyncScopeRow
          icon={UiIcons.settings}
          iconLabel="นำเข้าข้อมูลจากตั้งค่า"
          text={`นำเข้าข้อมูลจากตั้งค่า · ${scope.settingsImport.documents} รายการ`}
        />
      ) : null}
      {scope.settingsImport.lines > 0 ? (
        <UnsyncScopeRow
          icon={UiIcons.sheetList}
          iconLabel={lineTab}
          text={`${lineTab} · ${scope.settingsImport.lines} แถว · นำเข้าจากตั้งค่า`}
        />
      ) : null}
      {capturedDocs ? (
        <UnsyncScopeRow icon={UiIcons.recordBill} iconLabel="จับจากไฟล์" text={capturedDocs} />
      ) : null}
      {scope.captured.lines > 0 ? (
        <UnsyncScopeRow
          icon={UiIcons.sheetList}
          iconLabel={lineTab}
          text={`${lineTab} · ${scope.captured.lines} แถว · จับจากไฟล์`}
        />
      ) : null}
      {scope.supplierRows > 0 ? (
        <UnsyncScopeRow
          icon={UiIcons.suppliers}
          iconLabel={supplierTab}
          text={`${supplierTab} · ${scope.supplierRows} แถว`}
        />
      ) : null}
      {driveFileNames.map((name) => (
        <UnsyncScopeRow key={name} icon={UiIcons.driveFolder} iconLabel="ไฟล์ใน Google Drive" text={name} />
      ))}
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

function sheetDisplayLine(sheetName: string | undefined): ReactNode {
  const title = sheetName?.trim() || DATABASE_SHEET_TITLE;
  return (
    <p className="text-sm leading-snug">
      <span className="text-muted">ชีต </span>
      <span className="text-balance break-words text-ink">{title}</span>
    </p>
  );
}

function OutcomeSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-1.5">
      <p className="text-xs text-muted">{title}</p>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function OutcomeDocCard({ fileName, body }: { fileName: string; body: ReactNode }) {
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-[var(--glass-fill-subtle)] px-3 py-2.5">
      <p className="text-sm leading-snug text-ink text-balance break-words">{fileName}</p>
      {body ? <div className="mt-1.5 space-y-0.5 border-t border-[var(--line)]/60 pt-1.5 text-xs leading-snug text-muted">{body}</div> : null}
    </div>
  );
}

/** สรุปหลังบันทึกใบจับ — แยกชีต / ข้าม / อัปเดตแคตตาล็อก */
export function CapturedSaveOutcomeLayout({
  sheetName,
  showDrive,
  driveNote,
  docs,
}: {
  sheetName?: string;
  showDrive: boolean;
  driveNote?: string;
  docs: CapturedSaveDocOutcome[];
}) {
  const saved = docs.filter((doc) => doc.kind === "saved");
  const catalog = docs.filter((doc) => doc.kind === "catalog");
  const skipped = docs.filter((doc) => doc.kind === "skipped");

  return (
    <div className="captured-save-outcome flex w-full flex-col gap-3 text-start">
      <div className={`${saveConfirmBlockClass} border-[var(--line)] bg-[var(--glass-fill-subtle)]`}>
        <SaveConfirmSectionHeading
          id="captured-save-outcome-sheet"
          icon={UiIcons.fileSpreadsheet}
          label="บันทึกลงชีต"
        />
        {sheetDisplayLine(sheetName)}
        {showDrive && driveNote?.trim() ? (
          <p className="text-sm leading-snug">
            <span className="text-muted">Google Drive </span>
            <span className="text-balance break-words text-ink">{driveNote}</span>
          </p>
        ) : null}
      </div>

      <div className={`${saveConfirmBlockClass} border-[var(--line)] space-y-3`}>
        {saved.length > 0 ? (
          <OutcomeSection title="บันทึกใบเสนอราคา / บิลใหม่">
            {saved.map((doc) => (
              <OutcomeDocCard key={`saved-${doc.fileName}`} fileName={doc.fileName} body={null} />
            ))}
          </OutcomeSection>
        ) : null}

        {catalog.length > 0 ? (
          <OutcomeSection title={`อัปเดตข้อมูล${SUPPLIER_LABEL}ในชีต`}>
            {catalog.map((doc) => (
              <OutcomeDocCard
                key={`catalog-${doc.fileName}`}
                fileName={doc.fileName}
                body={
                  <>
                    <p>หัวใบตรงชีตแล้ว — อัปเดตเฉพาะแคตตาล็อก</p>
                    {doc.catalogChanges.map((line) => (
                      <p key={line}>{line}</p>
                    ))}
                  </>
                }
              />
            ))}
          </OutcomeSection>
        ) : null}

        {skipped.length > 0 ? (
          <OutcomeSection title="ข้าม (ไม่เขียนซ้ำ)">
            {skipped.map((doc) => (
              <OutcomeDocCard
                key={`skip-${doc.fileName}`}
                fileName={doc.fileName}
                body={<p>ข้อมูลหัวใบและบรรทัดตรงชีตแล้ว</p>}
              />
            ))}
          </OutcomeSection>
        ) : null}
      </div>
    </div>
  );
}