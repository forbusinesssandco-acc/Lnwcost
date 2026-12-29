"use client";

import { DeleteTrashGlyph, DownloadToDeviceGlyph, LucideGlyph, UiIcons } from "@/components/icons";
import { SettingsListDialogShell } from "@/components/settings-list-dialog-shell";
import { SettingsResourceRow } from "@/components/settings-resource-row";
import { Button, GlassHintIconButton, TextInput, focusRing } from "@/components/ui";
import type { LinkedSheet } from "@/lib/linked-sheets";
import { linkedSheetCanBeMain, linkedSheetSchemaPending } from "@/lib/sheets/schema-client";

export function SettingsSheetListDialog({
  open,
  onDismiss,
  titleId,
  refreshing,
  onRefresh,
  sheets,
  schemaCompatibleIds,
  schemaChecking,
  listLoading,
  editingId,
  editingName,
  renaming,
  onEditStart,
  onEditName,
  onEditCommit,
  onEditCancel,
  onRemove,
  onSetMain,
  onDownload,
  settingMainId,
  downloadingSheetId,
  activeSpreadsheetId,
  accountId,
}: {
  open: boolean;
  onDismiss: () => void;
  titleId: string;
  accountId: string;
  refreshing?: boolean;
  onRefresh?: () => void;
  activeSpreadsheetId: string;
  sheets: LinkedSheet[] | null;
  schemaCompatibleIds: string[] | null;
  schemaChecking?: boolean;
  listLoading?: boolean;
  editingId: string | null;
  editingName: string;
  renaming: boolean;
  onEditStart: (sheet: LinkedSheet) => void;
  onEditName: (value: string) => void;
  onEditCommit: (sheet: LinkedSheet) => void;
  onEditCancel: () => void;
  onRemove: (sheet: LinkedSheet) => void;
  onSetMain: (sheet: LinkedSheet) => void;
  onDownload: (sheet: LinkedSheet) => void;
  settingMainId?: string | null;
  downloadingSheetId?: string | null;
}) {
  const sheetCanBeMain = (sheetId: string) =>
    linkedSheetCanBeMain(accountId, sheetId, schemaCompatibleIds);
  const empty =
    !listLoading && sheets !== null && sheets.length === 0
      ? "ยังไม่มีชีต Google ใน Drive"
      : null;

  return (
    <SettingsListDialogShell
      open={open}
      onDismiss={onDismiss}
      title="รายการชีต"
      titleId={titleId}
      icon={UiIcons.sheetList}
      headerAside={
        onRefresh ? (
          <GlassHintIconButton
            hint="รีเฟรช"
            ariaLabel="รีเฟรชรายการชีต"
            aria-busy={refreshing}
            onClick={onRefresh}
          >
            <LucideGlyph icon={UiIcons.refresh} size={16} className={refreshing ? "animate-spin" : undefined} />
          </GlassHintIconButton>
        ) : null
      }
    >
      {listLoading ? (
        <p className="text-sm text-muted">กำลังอ่านรายการจาก Drive…</p>
      ) : empty ? (
        <p className="text-pretty text-sm text-muted">{empty}</p>
      ) : sheets !== null && sheets.length > 0 ? (
        <ul className="flex flex-col gap-2.5">
          {sheets.map((sheet) => {
            const editing = editingId === sheet.id;
            const label = sheet.title && sheet.title !== sheet.id ? sheet.title : "กำลังอ่านชื่อชีต";
            const isMain = Boolean(activeSpreadsheetId) && sheet.id === activeSpreadsheetId;
            const appReady = sheetCanBeMain(sheet.id);
            const schemaPending = linkedSheetSchemaPending(accountId, sheet.id);
            const showSetMain = !isMain && (appReady || (schemaChecking && schemaPending));
            return (
              <SettingsResourceRow
                key={sheet.id}
                label={label}
                badge={
                  isMain ? (
                    <span className="inline-flex items-center rounded-full border border-[var(--line)] bg-[var(--tone-positive-bg)] px-2 py-0.5 text-xs text-ink">
                      ชีตหลัก
                    </span>
                  ) : null
                }
                editing={editing}
                editField={
                  <>
                    <TextInput
                      className={`min-h-11 text-sm ${focusRing}`}
                      value={editingName}
                      autoFocus
                      disabled={renaming}
                      onChange={(event) => onEditName(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") onEditCommit(sheet);
                        if (event.key === "Escape") onEditCancel();
                      }}
                      onBlur={() => {
                        if (editingName.trim() && editingName.trim() !== sheet.title) onEditCommit(sheet);
                        else onEditCancel();
                      }}
                    />
                    {renaming && editing ? (
                      <p className="pt-1 text-xs text-muted">กำลังบันทึกชื่อ…</p>
                    ) : null}
                  </>
                }
                actions={
                  <>
                    {showSetMain ? (
                      <Button
                        type="button"
                        variant="quiet"
                        className="max-w-[9.5rem] shrink-0 whitespace-normal px-2.5 py-1.5 text-xs leading-snug"
                        disabled={renaming || Boolean(settingMainId) || (schemaChecking && !appReady)}
                        onClick={() => onSetMain(sheet)}
                      >
                        {settingMainId === sheet.id
                          ? "กำลังตั้ง…"
                          : schemaChecking && !appReady
                            ? "กำลังตรวจ…"
                            : "ตั้งเป็นชีตหลัก"}
                      </Button>
                    ) : null}
                    <GlassHintIconButton
                      hint="ดาวน์โหลด Excel"
                      ariaLabel={`ดาวน์โหลด ${label} เป็น Excel`}
                      className="glass-btn-emphasis"
                      disabled={renaming || Boolean(downloadingSheetId)}
                      onClick={() => onDownload(sheet)}
                    >
                      {downloadingSheetId === sheet.id ? (
                        <LucideGlyph icon={UiIcons.loader} size={16} className="animate-spin" aria-hidden />
                      ) : (
                        <DownloadToDeviceGlyph size={16} />
                      )}
                    </GlassHintIconButton>
                    <GlassHintIconButton
                      hint="แก้ชื่อ"
                      ariaLabel={`แก้ชื่อ ${label}`}
                      onClick={() => onEditStart(sheet)}
                    >
                      <LucideGlyph icon={UiIcons.pencilLine} size={16} />
                    </GlassHintIconButton>
                    <GlassHintIconButton
                      hint="ลบชีต"
                      ariaLabel={`ลบ ${label}`}
                      className="glass-btn-danger"
                      onClick={() => onRemove(sheet)}
                    >
                      <DeleteTrashGlyph size={16} />
                    </GlassHintIconButton>
                  </>
                }
              />
            );
          })}
        </ul>
      ) : null}
    </SettingsListDialogShell>
  );
}