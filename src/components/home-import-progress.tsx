"use client";

import { useEffect, useRef } from "react";
import type { CaptureBatchProgress } from "@/lib/capture-ingest";
import { Card, GlassHintIconButton } from "@/components/ui";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { useSmoothPercent } from "@/hooks/use-smooth-percent";

export function HomeImportProgress({
  progress,
  lead = "กำลังประมวลผล",
  plain = false,
  progressLabel = "ความคืบหน้าการอัปโหลด",
  onCancel,
  onReverseComplete,
}: {
  progress: CaptureBatchProgress;
  lead?: string;
  plain?: boolean;
  progressLabel?: string;
  onCancel?: () => void;
  onReverseComplete?: () => void;
}) {
  const smooth = useSmoothPercent();
  const reversing = progress.status === "cancelling";
  const retreatingRef = useRef(false);

  useEffect(() => {
    smooth.start();
    return () => smooth.clear();
  }, [smooth.start, smooth.clear]);

  useEffect(() => {
    if (reversing) return;
    if (progress.status !== "processing") {
      smooth.aim(progress.percent, null);
      return;
    }
    const start = progress.total > 0 ? (progress.index / progress.total) * 100 : 0;
    const end = progress.total > 0 ? ((progress.index + 1) / progress.total) * 100 : 100;
    const defaultCeiling = Math.min(99, Math.max(start + 1, end - 1));
    const creepCap = progress.creepCap ?? defaultCeiling;
    smooth.aim(Math.max(progress.percent, start + 0.5), creepCap);
  }, [
    progress.creepCap,
    progress.index,
    progress.percent,
    progress.status,
    progress.total,
    reversing,
    smooth.aim,
  ]);

  useEffect(() => {
    if (!reversing || retreatingRef.current) return;
    retreatingRef.current = true;
    smooth.retreat(() => {
      retreatingRef.current = false;
      onReverseComplete?.();
    });
  }, [reversing, onReverseComplete, smooth.retreat]);

  const percent = smooth.display ?? progress.percent;
  const percentShown = Math.round(percent);
  const cancelable = Boolean(onCancel) && progress.status === "processing";
  const stepText = reversing ? "กำลังยกเลิก" : progress.step;

  const body = (
    <>
      <div className="flex items-center justify-between gap-2 text-sm">
        <p className="truncate text-muted">
          {reversing ? "กำลังยกเลิก" : `${lead}: ${progress.fileName}`}
        </p>
        <div className="flex shrink-0 items-center gap-1">
          {cancelable ? (
            <GlassHintIconButton
              hint="ยกเลิกการอัปโหลด"
              ariaLabel="ยกเลิกการอัปโหลด"
              className="glass-btn-danger size-9 min-h-9 min-w-9"
              onClick={onCancel}
            >
              <LucideGlyph icon={UiIcons.close} size={16} className="text-[var(--color-destructive)]" />
            </GlassHintIconButton>
          ) : null}
          <p
            className={`num shrink-0 tabular-nums ${reversing ? "op-progress-pct--destructive" : "op-progress-pct"}`}
            aria-live="polite"
          >
            {percentShown}%
          </p>
        </div>
      </div>
      <div
        className="glass-chip h-3 overflow-hidden rounded-full"
        role="progressbar"
        aria-valuenow={percentShown}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={stepText ? `${progressLabel}: ${stepText}` : progressLabel}
      >
        <div
          className={`h-full rounded-full ${reversing ? "op-progress-bar-fill--destructive" : "op-progress-bar-fill"}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      {stepText ? (
        <p className={`text-xs ${reversing ? "text-[var(--color-destructive)]" : "text-ink"}`}>{stepText}</p>
      ) : null}
      {!reversing ? (
        <p className="text-xs text-muted">
          ไฟล์ {Math.min(progress.index + (progress.status === "processing" ? 1 : 0), progress.total)} จาก {progress.total}
        </p>
      ) : null}
    </>
  );
  if (plain) return <div className="space-y-2">{body}</div>;
  return <Card className="space-y-2">{body}</Card>;
}