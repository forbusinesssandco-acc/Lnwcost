"use client";

import type { ReactNode } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { type NoticeKind } from "@/lib/notice-kind";

/** Standard acknowledgement popup (success / info / warn / error). */
export function NoticeModal({
  open,
  onDismiss,
  title,
  description,
  noticeKind = "success",
  confirmLabel = "ตกลง",
  wide = false,
  secondaryLabel,
  onSecondary,
}: {
  open: boolean;
  onDismiss: () => void;
  title: string;
  description?: ReactNode;
  noticeKind?: NoticeKind;
  confirmLabel?: string;
  wide?: boolean;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  return (
    <ConfirmDialog
      open={open}
      onDismiss={onDismiss}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      tone="notice"
      noticeKind={noticeKind}
      wide={wide}
      noticeSecondaryLabel={secondaryLabel}
      onNoticeSecondary={onSecondary}
    />
  );
}