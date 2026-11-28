"use client";

import { NoticeModal } from "@/components/notice-modal";
import { StatusNoticeBanner } from "@/components/status-notice-banner";
import { successModalCopy } from "@/lib/notice-copy";
import { inferNoticeKind } from "@/lib/notice-kind";

/**
 * Success → centred notice modal; warn / error / info → inline banner.
 */
export function PageFeedback({
  message,
  onDismiss,
  className,
}: {
  message: string;
  onDismiss: () => void;
  className?: string;
}) {
  const trimmed = message.trim();
  if (!trimmed) return null;

  const kind = inferNoticeKind(trimmed);
  if (kind === "success") {
    const copy = successModalCopy(trimmed);
    return (
      <NoticeModal
        open
        onDismiss={onDismiss}
        title={copy.title}
        description={copy.description}
        noticeKind="success"
        wide={trimmed.length > 56}
      />
    );
  }

  return (
    <StatusNoticeBanner kind={kind} className={className}>
      {trimmed}
    </StatusNoticeBanner>
  );
}