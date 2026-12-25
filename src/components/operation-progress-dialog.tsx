"use client";

import { DismissibleOverlay, lnwOverlayPanelNarrow } from "@/components/dismissible-overlay";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { Button } from "@/components/ui";

const overlayWidth = lnwOverlayPanelNarrow;

function progressStepCaption(step: string, heading: string): string | null {
  const caption = step.trim();
  if (!caption || caption === heading.trim()) return null;
  return caption;
}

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
  const cancelable = Boolean(onCancel);
  const percentShown = Math.round(percent);
  const stepCaption = progressStepCaption(step, heading);
  const barLabel = stepCaption ?? heading;

  return (
    <DismissibleOverlay
      open={open}
      onDismiss={() => undefined}
      zIndexClass="z-[130]"
      dismissOnEscape={false}
      dismissOnScrim={false}
      contentClassName={overlayWidth}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="operation-progress-title"
        aria-busy="true"
        className="operation-progress-dialog app-dialog-shell liquid-glass-shell flex w-full min-w-0 flex-col gap-4 rounded-3xl px-4 py-4 sm:gap-5 sm:px-5 sm:py-5"
      >
        <header className="flex items-center gap-3 text-start">
          <span
            className={`app-dialog-icon inline-flex size-11 shrink-0 items-center justify-center rounded-2xl ${
              reversing ? "app-dialog-icon--danger" : "app-dialog-icon--info"
            }`}
            aria-hidden
          >
            <LucideGlyph icon={UiIcons.loader} size={22} className={`text-ink ${reversing ? "" : "animate-spin"}`} />
          </span>
          <h2 id="operation-progress-title" className="min-w-0 flex-1 text-balance text-base text-ink">
            {heading}
          </h2>
          <p
            className={`num shrink-0 text-2xl leading-none tabular-nums ${
              reversing ? "op-progress-pct--destructive" : "op-progress-pct"
            }`}
            aria-live="polite"
          >
            {percentShown}%
          </p>
        </header>

        <div className="space-y-2">
          <div
            className="glass-chip h-2.5 overflow-hidden rounded-full"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percentShown}
            aria-label={barLabel}
          >
            <div
              className={`h-full rounded-full transition-[width] duration-300 ease-out ${
                reversing ? "op-progress-bar-fill--destructive" : "op-progress-bar-fill"
              }`}
              style={{ width: `${percentShown}%` }}
            />
          </div>
          {stepCaption ? (
            <p className={`text-sm leading-snug ${reversing ? "text-[var(--color-destructive)]" : "text-muted"}`}>
              {stepCaption}
            </p>
          ) : null}
        </div>

        {cancelable ? (
          <div className="border-t border-[var(--line)] pt-4">
            <Button type="button" variant="cancel" className="min-h-11 w-full rounded-2xl" onClick={onCancel}>
              ยกเลิก
            </Button>
          </div>
        ) : (
          <span className="sr-only">กำลังดำเนินการ</span>
        )}
      </div>
    </DismissibleOverlay>
  );
}