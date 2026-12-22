"use client";

import { DeleteTrashGlyph, LucideGlyph, UiIcons } from "@/components/icons";
import { SettingsListDialogShell } from "@/components/settings-list-dialog-shell";
import { SettingsResourceRow } from "@/components/settings-resource-row";
import { Button, GlassHintIconButton, TextInput, focusRing } from "@/components/ui";
import type { LinkedSheet } from "@/lib/linked-sheets";

export function SettingsSheetListDialog({
  open,
  onDismiss,
  titleId,
  refreshing,
  onRefresh,
  usableSheets,
  schemaChecking,
  editingId,
  editingName,
  renaming,
  onEditStart,
  onEditName,
  onEditCommit,
  onEditCancel,
  onRemove,
  onSetMain,
  settingMainId,
  activeSpreadsheetId,
}: {
  open: boolean;
  onDismiss: () => void;
  titleId: string;
  refreshing?: boolean;
  onRefresh?: () => void;
  activeSpreadsheetId: string;
  usableSheets: LinkedSheet[] | null;
  schemaChecking: boolean;
  editingId: string | null;
  editingName: string;
  renaming: boolean;
  onEditStart: (sheet: LinkedSheet) => void;
  onEditName: (value: string) => void;
  onEditCommit: (sheet: LinkedSheet) => void;
  onEditCancel: () => void;
  onRemove: (sheet: LinkedSheet) => void;
  onSetMain: (sheet: LinkedSheet) => void;
  settingMainId?: string | null;
}) {
  const empty =
    usableSheets !== null && usableSheets.length === 0 && !schemaChecking
      ? "ยังไม่มีชีตที่ใช้งานกับแอปได้"
      : null;

  return (
    <SettingsListDialogShell
      open={open}
      onDismiss={onDismiss}
      title="รายการชีต"
      titleId={titleId}
      icon={UiIcons.sheetList}
      hint="เฉพาะชีตที่แท็บและหัวคอลัมน์ตรงกับแอป"
      headerAside={
        onRefresh ? (
          <GlassHintIconButton
            hint="รีเฟรช"
            ariaLabel="รีเฟรชรายการชีต"
            disabled={refreshing || schemaChecking}
            onClick={onRefresh}
          >
            <LucideGlyph icon={UiIcons.refresh} size={16} className={refreshing ? "animate-spin" : undefined} />
          </GlassHintIconButton>
        ) : null
      }
    >
      {schemaChecking && (usableSheets?.length ?? 0) === 0 ? (
        <p className="text-sm text-muted">กำลังตรวจโครงชีต</p>
      ) : empty ? (
        <p className="text-pretty text-sm text-muted">{empty}</p>
      ) : usableSheets !== null && usableSheets.length > 0 ? (
        <ul className="flex flex-col gap-2.5">
          {usableSheets.map((sheet) => {
            const editing = editingId === sheet.id;
            const label = sheet.title && sheet.title !== sheet.id ? sheet.title : "กำลังอ่านชื่อชีต";
            const isMain = Boolean(activeSpreadsheetId) && sheet.id === activeSpreadsheetId;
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
                    {!isMain ? (
                      <Button
                        type="button"
                        variant="quiet"
                        className="min-h-11 shrink-0 px-2.5 text-xs"
                        disabled={renaming || Boolean(settingMainId)}
                        onClick={() => onSetMain(sheet)}
                      >
                        {settingMainId === sheet.id ? "กำลังตั้ง…" : "ตั้งเป็นชีตหลัก"}
                      </Button>
                    ) : null}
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
      {schemaChecking && (usableSheets?.length ?? 0) > 0 ? (
        <p className="mt-3 text-sm text-muted">กำลังตรวจชีตที่เหลือ</p>
      ) : null}
    </SettingsListDialogShell>
  );
}