"use client";

import { DeleteTrashGlyph, LucideGlyph, UiIcons } from "@/components/icons";
import { SettingsListDialogShell } from "@/components/settings-list-dialog-shell";
import { SettingsResourceRow } from "@/components/settings-resource-row";
import { StatusNoticeBanner } from "@/components/status-notice-banner";
import { GlassHintIconButton, TextInput, focusRing } from "@/components/ui";
import { inferNoticeKind } from "@/lib/notice-kind";
import { safeGoogleHref } from "@/lib/google-external-links";

type FolderRow = { id: string; name: string; url: string };

export function SettingsFolderListDialog({
  open,
  onDismiss,
  titleId,
  refreshing,
  onRefresh,
  folders,
  folderNote,
  editingId,
  editingName,
  renaming,
  onEditStart,
  onEditName,
  onEditCommit,
  onEditCancel,
  onRemove,
}: {
  open: boolean;
  onDismiss: () => void;
  titleId: string;
  refreshing?: boolean;
  onRefresh?: () => void;
  folders: FolderRow[];
  folderNote: string;
  editingId: string | null;
  editingName: string;
  renaming: boolean;
  onEditStart: (folder: FolderRow) => void;
  onEditName: (value: string) => void;
  onEditCommit: (folder: FolderRow) => void;
  onEditCancel: () => void;
  onRemove: (folder: FolderRow) => void;
}) {
  const noteKind = folderNote ? inferNoticeKind(folderNote) : "info";
  const showNote = Boolean(folderNote) && folders.length > 0;

  return (
    <SettingsListDialogShell
      open={open}
      onDismiss={onDismiss}
      title="รายการโฟลเดอร์"
      titleId={titleId}
      icon={UiIcons.driveFolder}
      hint="โฟลเดอร์ใน Google Drive ที่ Lnwcost สร้างและจัดการ"
      headerAside={
        onRefresh ? (
          <GlassHintIconButton
            hint="รีเฟรช"
            ariaLabel="รีเฟรชรายการโฟลเดอร์"
            disabled={refreshing}
            onClick={onRefresh}
          >
            <LucideGlyph icon={UiIcons.refresh} size={16} className={refreshing ? "animate-spin" : undefined} />
          </GlassHintIconButton>
        ) : null
      }
    >
      {showNote ? (
        <StatusNoticeBanner kind={noteKind} className="mb-3">
          {folderNote}
        </StatusNoticeBanner>
      ) : null}
      {folders.length === 0 ? (
        <p className="text-pretty text-sm text-muted">{folderNote || "ยังไม่มีโฟลเดอร์"}</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {folders.map((item) => {
            const editing = editingId === item.id;
            return (
              <SettingsResourceRow
                key={item.id}
                href={editing ? undefined : safeGoogleHref(item.url)}
                label={item.name}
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
                      if (event.key === "Enter") onEditCommit(item);
                      if (event.key === "Escape") onEditCancel();
                    }}
                    onBlur={() => {
                      if (editingName.trim() && editingName.trim() !== item.name) onEditCommit(item);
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
                    <GlassHintIconButton
                      hint="แก้ชื่อ"
                      ariaLabel={`แก้ชื่อ ${item.name}`}
                      onClick={() => onEditStart(item)}
                    >
                      <LucideGlyph icon={UiIcons.pencilLine} size={16} />
                    </GlassHintIconButton>
                    <GlassHintIconButton
                      hint="ลบโฟลเดอร์"
                      ariaLabel={`ลบ ${item.name}`}
                      className="glass-btn-danger"
                      onClick={() => onRemove(item)}
                    >
                      <DeleteTrashGlyph size={16} />
                    </GlassHintIconButton>
                  </>
                }
              />
            );
          })}
        </ul>
      )}
    </SettingsListDialogShell>
  );
}