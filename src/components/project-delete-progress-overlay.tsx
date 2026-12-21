"use client";

import { AppDialogShell } from "@/components/app-dialog-shell";
import { DismissibleOverlay, lnwOverlayPanelNarrow } from "@/components/dismissible-overlay";
import { LucideGlyph, UiIcons } from "@/components/icons";

export function ProjectDeleteProgressOverlay({
  open,
  projectTitle,
  pendingOnly,
}: {
  open: boolean;
  projectTitle: string;
  /** ยังไม่ลงชีต — ถอนร่างในเครื่องเท่านั้น */
  pendingOnly?: boolean;
}) {
  return (
    <DismissibleOverlay
      open={open}
      onDismiss={() => {}}
      dismissOnEscape={false}
      dismissOnScrim={false}
      contentClassName={lnwOverlayPanelNarrow}
    >
      <div role="dialog" aria-modal="true" aria-busy="true" aria-label="กำลังลบโปรเจกต์">
        <AppDialogShell
          title="กำลังลบโปรเจกต์"
          description={
            pendingOnly
              ? `ถอน ${projectTitle} จากรายการในเครื่อง`
              : `ลบแท็บ ${projectTitle} ในชีตโปรเจกต์ และแถวค่าใช้จ่ายทั้งหมดในแท็บนั้น`
          }
          icon={
            <LucideGlyph
              icon={UiIcons.loader}
              size={22}
              className="animate-spin text-[var(--emerald)]"
              aria-hidden
            />
          }
          iconToneClass="app-dialog-icon--info"
          actions={null}
        />
      </div>
    </DismissibleOverlay>
  );
}