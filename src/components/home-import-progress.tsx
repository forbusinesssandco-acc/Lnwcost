import type { CaptureBatchProgress } from "@/lib/capture-ingest";
import { Card } from "@/components/ui";

export function HomeImportProgress({ progress }: { progress: CaptureBatchProgress }) {
  return (
    <Card className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-sm">
        <p className="truncate text-muted">กำลังประมวลผล: {progress.fileName}</p>
        <p className="num shrink-0">{progress.percent}%</p>
      </div>
      <div
        className="glass-chip h-3 overflow-hidden rounded-full"
        role="progressbar"
        aria-valuenow={progress.percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="ความคืบหน้าการอัปโหลด"
      >
        <div className="h-full rounded-full bg-emerald/80 transition-[width] duration-300 ease-out" style={{ width: `${progress.percent}%` }} />
      </div>
      <p className="text-xs text-muted">
        ไฟล์ {Math.min(progress.index + (progress.status === "processing" ? 1 : 0), progress.total)} จาก {progress.total}
      </p>
    </Card>
  );
}