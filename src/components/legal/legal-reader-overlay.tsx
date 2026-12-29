"use client";

import { PrivacyProse } from "@/components/legal/privacy-prose";
import { TermsProse } from "@/components/legal/terms-prose";
import { DismissibleOverlay, lnwOverlayPanelWide } from "@/components/dismissible-overlay";
import { OverlayCloseIconButton } from "@/components/ui";

export function LegalReaderOverlay({
  open,
  kind,
  onClose,
  onExitComplete,
}: {
  open: boolean;
  kind: "terms" | "privacy";
  onClose: () => void;
  onExitComplete?: () => void;
}) {
  const title = kind === "terms" ? "ข้อกำหนดการใช้งาน" : "นโยบายความเป็นส่วนตัว";

  return (
    <DismissibleOverlay
      open={open}
      onDismiss={onClose}
      dismissOnEscape
      dismissOnScrim={false}
      zIndexClass="z-[120]"
      contentClassName={`${lnwOverlayPanelWide} max-h-[min(88dvh,calc(100dvh-2rem))]`}
      onExitComplete={onExitComplete}
    >
      <div className="glass-card flex max-h-[min(88dvh,calc(100dvh-2rem))] w-full min-w-0 flex-col gap-3 rounded-3xl px-4 py-4 sm:px-5 sm:py-5">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--line)]/55 pb-3">
          <h2 className="text-balance text-base text-ink">{title}</h2>
          <OverlayCloseIconButton onClick={onClose} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain lnw-scrollbar-v text-start pr-1">
          {kind === "terms" ? <TermsProse embedded /> : <PrivacyProse embedded />}
        </div>
      </div>
    </DismissibleOverlay>
  );
}