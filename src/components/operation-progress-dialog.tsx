"use client";

import { LoaderCircle } from "lucide-react";
import { AppDialogShell } from "@/components/app-dialog-shell";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { LucideGlyph } from "@/components/icons";
import { Button } from "@/components/ui";

const overlayWidth = "mx-auto w-full max-w-[min(22rem,calc(100%-0.5rem))]";

export function OperationProgressDialog({
  open,
  title,
  percent,
  step,
  reversing,
  onCancel,
}: {
  open: boolean;
  title?: string;
  percent: number;
  step: string;
  reversing?: boolean;
  onCancel?: () => void;
}) {
  const heading = title ?? (reversing ? "กำลังยกเลิก" : "กำลังบันทึก");
  const cancelable = Boolean(onCancel) && !reversing;
  const percentShown = Math.round(percent);

  return (
    <DismissibleOverlay
      open={open}
      onDismiss={() => undefined}
      zIndexClass="z-[130]"
      contentClassName={overlayWidth}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="operation-progress-title" aria-busy="true">
        <AppDialogShell
          title={heading}
          titleId="operation-progress-title"
          icon={
            <LucideGlyph icon={LoaderCircle} size={22} className={`text-ink ${reversing ? "" : "animate-spin"}`} />
          }
          iconToneClass={reversing ? "app-dialog-icon--danger" : "app-dialog-icon--info"}
          description={
            <div className="flex w-full flex-col gap-3">
              <p
                className={`num text-3xl tabular-nums ${reversing ? "op-progress-pct--destructive animate-pulse" : "op-progress-pct"}`}
                aria-live="polite"
              >
                {percentShown}%
              </p>
              <div
                className="h-1.5 overflow-hidden rounded-full bg-[var(--line)]"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percentShown}
                aria-label={step || heading}
              >
                <div
                  className={`h-full rounded-full ${
                    reversing ? "op-progress-bar-fill--destructive animate-pulse" : "op-progress-bar-fill"
                  }`}
                  style={{ width: `${percent}%` }}
                />
              </div>
              <p className={`text-sm ${reversing ? "text-[var(--color-destructive)]" : "text-muted"}`}>{step}</p>
            </div>
          }
          descriptionClassName="w-full max-w-none text-center"
          actions={
            cancelable ? (
              <Button type="button" variant="cancel" className="min-h-11 w-full rounded-2xl" onClick={onCancel}>
                ยกเลิก
              </Button>
            ) : (
              <span className="sr-only">กำลังดำเนินการ</span>
            )
          }
        />
      </div>
    </DismissibleOverlay>
  );
}