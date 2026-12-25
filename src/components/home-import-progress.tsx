"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { CaptureBatchProgress } from "@/lib/capture-ingest";
import {
  CAPTURE_PROGRESS_PHASES,
  capturePhaseState,
  captureProgressPhaseIndex,
  captureStepUserLabel,
} from "@/lib/capture-progress-display";
import { appDialogShellClassName } from "@/components/app-dialog-shell";
import { Button, GlassHintIconButton } from "@/components/ui";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { useSmoothPercent } from "@/hooks/use-smooth-percent";

function CaptureProgressStepper({
  activePhase,
  reversing,
  compact,
}: {
  activePhase: number;
  reversing: boolean;
  compact?: boolean;
}) {
  return (
    <ol
      className={`flex min-w-0 items-start ${compact ? "gap-0.5" : "gap-1"}`}
      aria-label="ขั้นตอนการนำเข้า"
    >
      {CAPTURE_PROGRESS_PHASES.map((phase, index) => {
        const state = capturePhaseState(index, activePhase);
        const isLast = index === CAPTURE_PROGRESS_PHASES.length - 1;
        const dotActive = state === "active" && !reversing;
        const dotDone = state === "done" && !reversing;
        const dotDanger = reversing && state === "active";
        return (
          <li key={phase.id} className={`flex min-w-0 flex-1 items-start ${isLast ? "" : "gap-1"}`}>
            <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center">
              <span
                className={`block size-2 shrink-0 rounded-full ${
                  dotDanger
                    ? "bg-[var(--color-destructive)]"
                    : dotDone
                      ? "bg-[var(--emerald)]"
                      : dotActive
                        ? "bg-[var(--emerald)] ring-4 ring-[color-mix(in_srgb,var(--emerald)_22%,transparent)]"
                        : "bg-[var(--line)]"
                }`}
                aria-hidden
              />
              <span
                className={`w-full truncate leading-tight ${
                  compact ? "text-[0.625rem]" : "text-[0.6875rem]"
                } ${state === "active" ? "text-ink" : state === "done" ? "text-muted" : "text-muted/80"}`}
              >
                {phase.label}
              </span>
            </div>
            {!isLast ? (
              <span
                className={`mt-[0.1875rem] h-px min-w-[0.5rem] flex-1 ${
                  index < activePhase && !reversing ? "bg-[color-mix(in_srgb,var(--emerald)_45%,var(--line))]" : "bg-[var(--line)]"
                }`}
                aria-hidden
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

export function HomeImportProgress({
  progress,
  lead = "กำลังนำเข้าเอกสาร",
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
  const titleId = useId();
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
  const activePhase = captureProgressPhaseIndex(view);
  const stepDetail = captureStepUserLabel(reversing ? "กำลังยกเลิก" : view.step, reversing);
  const heading = reversing ? "กำลังยกเลิกการนำเข้า" : lead;
  const fileOrdinal = Math.min(view.index + (view.status === "processing" ? 1 : 0), view.total);
  const fileMeta = `ไฟล์ ${fileOrdinal} จาก ${view.total}`;

  const body = (
    <>
      <header className={`flex items-start gap-3 ${plain ? "gap-2" : ""}`}>
        <span
          className={`inline-flex shrink-0 items-center justify-center rounded-2xl ${
            plain ? "size-9" : "size-11"
          } ${reversing ? "app-dialog-icon app-dialog-icon--danger" : "app-dialog-icon app-dialog-icon--info"}`}
          aria-hidden
        >
          <LucideGlyph
            icon={UiIcons.loader}
            size={plain ? 18 : 22}
            className={`text-ink ${reversing ? "" : "animate-spin"}`}
          />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <h2
            id={plain ? undefined : titleId}
            className={`text-balance text-ink ${plain ? "text-sm" : "text-base"}`}
          >
            {heading}
          </h2>
          {!plain ? (
            <p className="truncate text-sm text-muted" title={view.fileName}>
              {view.fileName}
            </p>
          ) : (
            <p className="truncate text-xs text-muted" title={view.fileName}>
              {view.fileName}
            </p>
          )}
        </div>
        {!plain ? (
          <p
            className={`num shrink-0 text-2xl leading-none tabular-nums ${
              reversing ? "op-progress-pct--destructive" : "op-progress-pct"
            }`}
            aria-live="polite"
          >
            {percentShown}%
          </p>
        ) : (
          <div className="flex shrink-0 items-center gap-1">
            <p
              className={`num shrink-0 tabular-nums text-sm ${reversing ? "op-progress-pct--destructive" : "op-progress-pct"}`}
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
        )}
      </header>

      <CaptureProgressStepper activePhase={activePhase} reversing={reversing} compact={plain} />

      <div className="space-y-2">
        <div
          className={`glass-chip overflow-hidden rounded-full ${plain ? "h-2.5" : "h-3"}`}
          role="progressbar"
          aria-valuenow={percentShown}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={stepDetail ? `${progressLabel}: ${stepDetail}` : progressLabel}
        >
          <div
            ref={playToEnd ? barRef : undefined}
            className={`h-full rounded-full ${reversing ? "op-progress-bar-fill--destructive" : "op-progress-bar-fill"}`}
            style={playToEnd ? undefined : { width: `${percent}%` }}
          />
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className={`min-w-0 flex-1 text-pretty leading-snug ${plain ? "text-xs" : "text-sm"} ${reversing ? "text-[var(--color-destructive)]" : "text-ink"}`}>
            {stepDetail}
          </p>
          {plain ? (
            <p className="shrink-0 text-xs text-muted">
              {view.total > 1 ? `ไฟล์ ${fileOrdinal} จาก ${view.total}` : null}
            </p>
          ) : null}
        </div>
        {!plain ? <p className="text-xs text-muted">{fileMeta}</p> : null}
      </div>

      {!plain && cancelable ? (
        <div className="border-t border-[var(--line)] pt-4">
          <Button type="button" variant="cancel" className="min-h-11 w-full rounded-2xl" onClick={onCancel}>
            ยกเลิกการนำเข้า
          </Button>
        </div>
      ) : null}
    </>
  );

  if (plain) return <div className="space-y-3">{body}</div>;
  return (
    <div className={`home-import-progress ${appDialogShellClassName}`} role="document" aria-labelledby={titleId}>
      {body}
    </div>
  );
}