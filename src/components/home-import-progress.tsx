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
    smooth.aim(progress.percent);
  }, [progress.percent, smooth.aim]);

  const percent = smooth.display ?? progress.percent;

  const body = (
    <>
      <div className="flex items-center justify-between gap-2 text-sm">
        <p className="truncate text-muted">
          {lead}: {progress.fileName}
        </p>
        <p className="num shrink-0">{percent}%</p>
      </div>
      <div
        className="glass-chip h-3 overflow-hidden rounded-full"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={progressLabel}
      >
        <div
          className="h-full rounded-full bg-emerald/80 transition-[width] duration-150 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="text-xs text-muted">
        ไฟล์ {Math.min(progress.index + (progress.status === "processing" ? 1 : 0), progress.total)} จาก {progress.total}
      </p>
    </>
  );
  if (plain) return <div className="space-y-2">{body}</div>;
  return <Card className="space-y-2">{body}</Card>;
}