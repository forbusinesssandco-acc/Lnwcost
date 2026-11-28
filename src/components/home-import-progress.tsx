"use client";

import { useEffect } from "react";
import type { CaptureBatchProgress } from "@/lib/capture-ingest";
import { Card } from "@/components/ui";
import { useSmoothPercent } from "@/hooks/use-smooth-percent";

export function HomeImportProgress({
  progress,
  lead = "กำลังประมวลผล",
  plain = false,
  progressLabel = "ความคืบหน้าการอัปโหลด",
}: {
  progress: CaptureBatchProgress;
  lead?: string;
  plain?: boolean;
  progressLabel?: string;
}) {
  const smooth = useSmoothPercent();

  useEffect(() => {
    smooth.start();
    return () => smooth.clear();
  }, [smooth.start, smooth.clear]);

  useEffect(() => {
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
    smooth.aim,
  ]);

  const percent = smooth.display ?? progress.percent;
  const percentShown = Math.round(percent);

  const body = (
    <>
      <div className="flex items-center justify-between gap-2 text-sm">
        <p className="truncate text-muted">
          {lead}: {progress.fileName}
        </p>
        <p className="num op-progress-pct shrink-0">{percentShown}%</p>
      </div>
      <div
        className="glass-chip h-3 overflow-hidden rounded-full"
        role="progressbar"
        aria-valuenow={percentShown}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={progress.step ? `${progressLabel}: ${progress.step}` : progressLabel}
      >
        <div
          className="op-progress-bar-fill h-full rounded-full"
          style={{ width: `${percent}%` }}
        />
      </div>
      {progress.step ? (
        <p className="text-xs text-ink">{progress.step}</p>
      ) : null}
      <p className="text-xs text-muted">
        ไฟล์ {Math.min(progress.index + (progress.status === "processing" ? 1 : 0), progress.total)} จาก {progress.total}
      </p>
    </>
  );
  if (plain) return <div className="space-y-2">{body}</div>;
  return <Card className="space-y-2">{body}</Card>;
}