"use client";

import { useEffect, useRef, useState } from "react";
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
  playToEnd = false,
  onPlayComplete,
}: {
  progress: CaptureBatchProgress;
  lead?: string;
  plain?: boolean;
  progressLabel?: string;
  onCancel?: () => void;
  onReverseComplete?: () => void;
  /** ไล่แถบถึง 100% ให้จบก่อนปิด แม้ไฟล์จะเสร็จเร็ว */
  playToEnd?: boolean;
  onPlayComplete?: () => void;
}) {
  const { display, aim, start, clear, retreat } = useSmoothPercent();
  const reversing = progress.status === "cancelling";
  const retreatingRef = useRef(false);
  const barRef = useRef<HTMLDivElement>(null);
  const shownRef = useRef(0);
  const marksRef = useRef<CaptureBatchProgress[]>([]);
  const onPlayCompleteRef = useRef(onPlayComplete);
  const [played, setPlayed] = useState<CaptureBatchProgress | null>(null);

  useEffect(() => {
    onPlayCompleteRef.current = onPlayComplete;
  }, [onPlayComplete]);

  useEffect(() => {
    start();
    return () => clear();
  }, [start, clear]);

  useEffect(() => {
    if (playToEnd || reversing) return;
    aim(progress.percent, null);
  }, [playToEnd, progress.percent, progress.status, reversing, aim]);

  useEffect(() => {
    if (!playToEnd || reversing) return;
    const marks = marksRef.current;
    const prev = marks[marks.length - 1];
    if (
      prev &&
      prev.percent === progress.percent &&
      prev.step === progress.step &&
      prev.status === progress.status &&
      prev.fileName === progress.fileName
    ) {
      return;
    }
    marks.push(progress);
  }, [playToEnd, progress, reversing]);

  useEffect(() => {
    if (!playToEnd || reversing) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let lastStepAt = 0;
    let paintedPercent = -1;
    let paintedStep = "";
    let playedFile = "";

    const paint = (mark: CaptureBatchProgress, percent: number) => {
      if (barRef.current) barRef.current.style.width = `${percent}%`;
      if (percent === paintedPercent && mark.step === paintedStep && mark.fileName === playedFile) return;
      paintedPercent = percent;
      paintedStep = mark.step ?? "";
      playedFile = mark.fileName;
      setPlayed({ ...mark, percent });
    };

    const tick = (now: number) => {
      const marks = marksRef.current;
      const target = marks[marks.length - 1];
      if (!target) {
        frame = requestAnimationFrame(tick);
        return;
      }
      if (reduce) {
        const percent = target.status === "processing" ? target.percent : 100;
        shownRef.current = percent;
        paint(target, percent);
        if (target.status !== "processing" && percent >= 100) onPlayCompleteRef.current?.();
        return;
      }
      const gap = target.percent - shownRef.current;
      if (gap > 0) {
        const wait = gap >= 15 ? 16 : gap >= 6 ? 32 : gap >= 2 ? 80 : 140;
        if (now - lastStepAt >= wait) {
          lastStepAt = now;
          shownRef.current += 1;
        }
      }
      const shown = shownRef.current;
      const reached = [...marks].reverse().find((mark) => mark.percent <= shown) ?? marks[0]!;
      paint(reached, shown);
      const batchDone = target.status !== "processing" && shown >= target.percent && target.percent >= 100;
      if (batchDone) {
        onPlayCompleteRef.current?.();
        return;
      }
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playToEnd, reversing]);

  useEffect(() => {
    if (!reversing || retreatingRef.current) return;
    retreatingRef.current = true;
    retreat(() => {
      retreatingRef.current = false;
      onReverseComplete?.();
    });
  }, [reversing, onReverseComplete, retreat]);

  const percent = playToEnd ? (played?.percent ?? 0) : (display ?? progress.percent);
  const percentShown = Math.round(percent);
  const view = playToEnd && played ? played : progress;
  const cancelable = Boolean(onCancel) && progress.status === "processing";
  const stepText = reversing ? "กำลังยกเลิก" : view.step;

  const body = (
    <>
      <div className="flex items-center justify-between gap-2 text-sm">
        <p className="truncate text-muted">
          {reversing ? "กำลังยกเลิก" : `${lead}: ${view.fileName}`}
        </p>
        <div className="flex shrink-0 items-center gap-1">
          <p
            className={`num shrink-0 tabular-nums ${reversing ? "op-progress-pct--destructive" : "op-progress-pct"}`}
            aria-live="polite"
          >
            {percentShown}%
          </p>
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
          ref={playToEnd ? barRef : undefined}
          className={`h-full rounded-full ${reversing ? "op-progress-bar-fill--destructive" : "op-progress-bar-fill"}`}
          style={playToEnd ? undefined : { width: `${percent}%` }}
        />
      </div>
      {stepText ? (
        <p className={`text-xs ${reversing ? "text-[var(--color-destructive)]" : "text-ink"}`}>{stepText}</p>
      ) : null}
      {!reversing ? (
        <p className="text-xs text-muted">
          ไฟล์ {Math.min(view.index + (view.status === "processing" ? 1 : 0), view.total)} จาก {view.total}
        </p>
      ) : null}
    </>
  );
  if (plain) return <div className="space-y-2">{body}</div>;
  return <Card className="space-y-2">{body}</Card>;
}