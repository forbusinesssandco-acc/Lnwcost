"use client";

import { useRouter } from "next/navigation";
import { NoticeModal } from "@/components/notice-modal";
import { StatusNoticeBanner } from "@/components/status-notice-banner";
import { failureModalCopy, isCompanySavedSheetPushFailed, successModalCopy } from "@/lib/notice-copy";
import { inferNoticeKind, type NoticeKind } from "@/lib/notice-kind";

function noticeUseModal(message: string): boolean {
  return message.length > 36 || /[·\n]/.test(message);
}

function NoticeFeedbackModal({
  kind,
  message,
  onDismiss,
  sheetSettingsAction,
}: {
  kind: NoticeKind;
  message: string;
  onDismiss: () => void;
  sheetSettingsAction?: () => void;
}) {
  const copy =
    kind === "success" ? successModalCopy(message) : failureModalCopy(message, kind === "warn" ? "warn" : "error");
  return (
    <NoticeModal
      open
      onDismiss={onDismiss}
      title={copy.title}
      description={copy.description}
      noticeKind={kind}
      wide={Boolean(copy.description) || message.length > 56}
      secondaryLabel={sheetSettingsAction ? "ไปตั้งค่าชีต" : undefined}
      onSecondary={sheetSettingsAction}
    />
  );
}

/**
 * ข้อความยาวหรือหลายประโยค → โมดัลกลางจอ; success เท่านั้นที่โมดัลสำหรับข้อความสั้น ๆ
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
  const router = useRouter();
  const trimmed = message.trim();
  if (!trimmed) return null;

  const kind = inferNoticeKind(trimmed);
  const sheetSettingsAction = isCompanySavedSheetPushFailed(trimmed)
    ? () => router.push("/settings")
    : undefined;
  if (kind === "success" || ((kind === "error" || kind === "warn") && noticeUseModal(trimmed))) {
    return (
      <NoticeFeedbackModal
        kind={kind}
        message={trimmed}
        onDismiss={onDismiss}
        sheetSettingsAction={sheetSettingsAction}
      />
    );
  }

  return (
    <StatusNoticeBanner kind={kind} className={className}>
      {trimmed}
    </StatusNoticeBanner>
  );
}