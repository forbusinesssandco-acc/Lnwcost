"use client";

import { useId, type ReactNode } from "react";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { Button } from "@/components/ui";

type ConfirmTone = "danger" | "neutral" | "notice";

export function ConfirmDialog({
  open,
  onDismiss,
  title,
  description,
  cancelLabel = "ยกเลิก",
  confirmLabel,
  onConfirm,
  tone = "danger",
  pending = false,
  contentClassName,
  descriptionClassName,
}: {
  open: boolean;
  onDismiss: () => void;
  title: string;
  description?: ReactNode;
  cancelLabel?: string;
  confirmLabel: string;
  onConfirm?: () => void;
  tone?: ConfirmTone;
  pending?: boolean;
  contentClassName?: string;
  descriptionClassName?: string;
}) {
  const titleId = useId();
  const descId = useId();

  return (
    <DismissibleOverlay
      open={open}
      onDismiss={onDismiss}
      contentClassName={contentClassName ?? "w-full max-w-[22rem]"}
    >
      <div
        role={tone === "notice" ? "dialog" : "alertdialog"}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className="glass-card flex flex-col gap-5 rounded-[1.75rem] px-5 py-5 text-center"
      >
        <div className="flex flex-col items-center gap-2.5">
          <h2
            id={titleId}
            className={`text-balance text-lg leading-snug ${
              tone === "notice" ? "text-[var(--ok)]" : "text-[var(--color-destructive)]"
            }`}
          >
            {title}
          </h2>
          {description ? (
            <div id={descId} className={descriptionClassName ?? "text-pretty text-sm leading-relaxed text-muted"}>
              {description}
            </div>
          ) : null}
        </div>
        <div className={tone === "notice" ? "flex justify-center" : "grid grid-cols-2 gap-2"}>
          {tone === "notice" ? null : (
            <Button type="button" variant="cancel" className="min-h-11 w-full" disabled={pending} onClick={onDismiss}>
              {cancelLabel}
            </Button>
          )}
          <Button
            type="button"
            variant={tone === "notice" ? "confirm" : "danger"}
            className="min-h-11 w-full"
            disabled={pending}
            onClick={() => (onConfirm ? onConfirm() : onDismiss())}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </DismissibleOverlay>
  );
}
