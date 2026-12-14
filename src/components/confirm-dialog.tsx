"use client";

import { useId, type ReactNode } from "react";
import { AppDialogShell } from "@/components/app-dialog-shell";
import {
  DismissibleOverlay,
  lnwOverlayPanelNarrow,
  lnwOverlayPanelWide,
} from "@/components/dismissible-overlay";
import {
  DeleteTrashGlyph,
  LucideGlyph,
  NoticeIcons,
  RestoreGlyph,
  UiIcons,
  type LucideIcon,
} from "@/components/icons";
import { Button } from "@/components/ui";
import { type NoticeKind } from "@/lib/notice-kind";

type ConfirmTone = "danger" | "neutral" | "notice";

const noticeIcon: Record<NoticeKind, LucideIcon> = NoticeIcons;

const noticeIconTone: Record<NoticeKind, string> = {
  success: "app-dialog-icon--success",
  info: "app-dialog-icon--info",
  warn: "app-dialog-icon--warn",
  error: "app-dialog-icon--error",
};

const defaultOverlayWidth = lnwOverlayPanelNarrow;
const wideOverlayWidth = lnwOverlayPanelWide;

export function ConfirmDialog({
  open,
  onDismiss,
  title,
  description,
  cancelLabel = "ยกเลิก",
  confirmLabel,
  onConfirm,
  tone = "danger",
  intent = "default",
  noticeKind = "info",
  pending = false,
  confirmDisabled = false,
  dismissOnEscape = true,
  contentClassName,
  descriptionClassName,
  wide = false,
  noticeSecondaryLabel,
  onNoticeSecondary,
}: {
  open: boolean;
  onDismiss: () => void;
  title: string;
  description?: ReactNode;
  cancelLabel?: string;
  confirmLabel: string;
  onConfirm?: () => void;
  tone?: ConfirmTone;
  intent?: "default" | "save" | "unsync" | "restore" | "logout";
  noticeKind?: NoticeKind;
  pending?: boolean;
  confirmDisabled?: boolean;
  dismissOnEscape?: boolean;
  contentClassName?: string;
  descriptionClassName?: string;
  wide?: boolean;
  noticeSecondaryLabel?: string;
  onNoticeSecondary?: () => void;
}) {
  const titleId = useId();
  const descId = useId();

  const icon =
    tone === "notice" ? (
      <LucideGlyph icon={noticeIcon[noticeKind]} size={22} />
    ) : intent === "restore" ? (
      <RestoreGlyph size={22} />
    ) : intent === "logout" ? (
      <LucideGlyph icon={UiIcons.signOut} size={22} className="text-[var(--color-destructive)]" />
    ) : intent === "save" || tone === "neutral" ? (
      <LucideGlyph icon={UiIcons.fileSpreadsheet} size={22} className="text-[var(--emerald)]" />
    ) : intent === "unsync" ? (
      <LucideGlyph icon={UiIcons.cloudOff} size={22} className="text-[var(--amber)]" />
    ) : (
      <DeleteTrashGlyph size={22} />
    );

  const iconToneClass =
    tone === "notice"
      ? noticeIconTone[noticeKind]
      : intent === "restore"
        ? "app-dialog-icon--info"
        : intent === "logout"
          ? "app-dialog-icon--danger"
          : intent === "save" || tone === "neutral"
            ? "app-dialog-icon--info"
            : intent === "unsync"
              ? "app-dialog-icon--warn"
              : "app-dialog-icon--danger";

  const actions =
    tone === "notice" ? (
      noticeSecondaryLabel && onNoticeSecondary ? (
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <Button
            type="button"
            variant="cancel"
            className="min-h-11 w-full rounded-2xl"
            disabled={pending}
            onClick={onDismiss}
          >
            {confirmLabel}
          </Button>
          <Button
            type="button"
            variant="primary"
            className="min-h-11 w-full rounded-2xl"
            disabled={pending || confirmDisabled}
            onClick={() => {
              onNoticeSecondary();
              onDismiss();
            }}
          >
            {noticeSecondaryLabel}
          </Button>
        </div>
      ) : (
        <div className="flex justify-center pt-0.5">
          <Button
            type="button"
            variant="primary"
            className="min-h-11 min-w-[8.5rem] rounded-2xl px-4"
            disabled={pending || confirmDisabled}
            onClick={() => (onConfirm ? onConfirm() : onDismiss())}
          >
            {confirmLabel}
          </Button>
        </div>
      )
    ) : (
      <div className="grid grid-cols-2 gap-2 pt-0.5">
        <Button type="button" variant="cancel" className="min-h-11 w-full rounded-2xl" disabled={pending} onClick={onDismiss}>
          {cancelLabel}
        </Button>
        <Button
          type="button"
          variant={tone === "neutral" ? "primary" : "danger"}
          className="min-h-11 w-full rounded-2xl"
          disabled={pending || confirmDisabled}
          onClick={() => (onConfirm ? onConfirm() : onDismiss())}
        >
          {tone === "danger" && intent !== "logout" ? <DeleteTrashGlyph size={16} /> : null}
          {intent === "restore" ? <RestoreGlyph size={16} /> : null}
          {intent === "logout" ? (
            <LucideGlyph icon={UiIcons.signOut} size={16} className="text-[var(--color-destructive)]" />
          ) : null}
          {confirmLabel}
        </Button>
      </div>
    );

  return (
    <DismissibleOverlay
      open={open}
      onDismiss={onDismiss}
      dismissOnEscape={dismissOnEscape && !pending}
      dismissOnScrim={!pending}
      contentClassName={contentClassName ?? (wide ? wideOverlayWidth : defaultOverlayWidth)}
    >
      <div
        role={tone === "notice" ? "dialog" : "alertdialog"}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
      >
        <AppDialogShell
          title={title}
          titleId={titleId}
          description={description}
          descId={descId}
          descriptionClassName={descriptionClassName}
          icon={icon}
          iconToneClass={iconToneClass}
          actions={actions}
        />
      </div>
    </DismissibleOverlay>
  );
}