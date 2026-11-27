"use client";

import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { Button } from "@/components/ui";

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

  return (
    <DismissibleOverlay
      open={open}
      onDismiss={() => undefined}
      zIndexClass="z-[130]"
      contentClassName="mx-auto w-full max-w-[min(22rem,calc(100%-0.5rem))]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="operation-progress-title"
        aria-busy="true"
        className="glass-card space-y-3 rounded-3xl p-5 text-center"
      >
        <h2 id="operation-progress-title" className="font-normal">
          {heading}
        </h2>
        <p
          className={`num text-3xl tabular-nums ${reversing ? "animate-pulse text-[var(--color-destructive)]" : "text-ink"}`}
          aria-live="polite"
        >
          {percent}%
        </p>
        <div
          className="h-1.5 overflow-hidden rounded-full bg-[var(--line)]"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-label={step || heading}
        >
          <div
            className={`h-full rounded-full transition-[width] duration-150 ease-out ${
              reversing ? "animate-pulse bg-[var(--color-destructive)]" : "bg-[var(--ok)]"
            }`}
            style={{ width: `${percent}%` }}
          />
        </div>
        <p className={`text-sm ${reversing ? "text-[var(--color-destructive)]" : "text-muted"}`}>{step}</p>
        {cancelable ? (
          <Button type="button" variant="cancel" className="min-h-11 w-full" onClick={onCancel}>
            ยกเลิก
          </Button>
        ) : null}
      </div>
    </DismissibleOverlay>
  );
}