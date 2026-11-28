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
      smooth.aim(progress.percent);
      return;
    }
    const start = progress.total > 0 ? (progress.index / progress.total) * 100 : 0;
    const end = progress.total > 0 ? ((progress.index + 1) / progress.total) * 100 : 100;
    const ceiling = Math.min(99, Math.max(start + 1, end - 1));
    let next = Math.max(progress.percent, start + 1);
    smooth.aim(next);
    const timer = window.setInterval(() => {
      const gap = ceiling - next;
      if (gap <= 0.5) return;
      next = Math.min(ceiling, next + Math.max(0.6, gap * 0.07));
      smooth.aim(Math.round(next));
    }, 400);
    return () => window.clearInterval(timer);
  }, [progress.index, progress.percent, progress.status, progress.total, smooth.aim]);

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
        aria-label={progress.step ? `${progressLabel}: ${progress.step}` : progressLabel}
      >
        <div
          className="h-full rounded-full bg-emerald/80 transition-[width] duration-150 ease-out"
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