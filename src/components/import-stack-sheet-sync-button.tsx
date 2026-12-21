"use client";

import { m, useReducedMotion } from "framer-motion";
import { lnwSpringLayout, motion } from "@/components/motion-provider";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { GlassHintIconButton } from "@/components/ui";

export function ImportStackSheetSyncButton({
  syncing,
  sheetSaved,
  syncPercent,
  onClick,
  variant = "toolbar",
  disabled = false,
}: {
  syncing: boolean;
  sheetSaved: boolean;
  syncPercent: number | null;
  onClick: () => void;
  disabled?: boolean;
  /** `thumb` — แถวไอคอนบน thumbnail (ขนาดเท่าถังขยะ) */
  variant?: "toolbar" | "thumb";
}) {
  const reduceMotion = useReducedMotion();
  const dense = variant === "thumb";
  const iconSize = dense ? 14 : 17;
  const percentClass = dense ? "text-[10px]" : "text-[0.6875rem]";
  const hint =
    syncing && syncPercent != null
      ? `กำลังบันทึก… ${syncPercent}%`
      : syncing
        ? "กำลังบันทึก…"
        : sheetSaved
          ? "บันทึกแล้ว"
          : "บันทึก";
  const ariaLabel =
    syncing && syncPercent != null ? `กำลังบันทึก ${syncPercent} เปอร์เซ็นต์` : hint;
  const showWaves = syncing && !reduceMotion;
  const iconTone = syncing ? "text-[var(--ok)]" : sheetSaved ? "text-[var(--ok)]" : "text-ink";
  const percentTone = syncing ? "op-progress-pct" : "text-[var(--emerald-ink)]";

  return (
    <GlassHintIconButton
      hint={hint}
      ariaLabel={ariaLabel}
      disabled={disabled || syncing || sheetSaved}
      aria-busy={syncing}
      aria-valuenow={syncing && syncPercent != null ? syncPercent : undefined}
      aria-valuemin={syncing ? 0 : undefined}
      aria-valuemax={syncing ? 100 : undefined}
      className={`import-stack-sheet-sync-btn shrink-0${
        dense ? " !size-8 !min-h-8 !rounded-lg" : ""
      } ${showWaves || sheetSaved || syncing ? "overflow-visible" : ""}${
        sheetSaved ? " glass-btn-sync-done" : ""
      }`}
      onClick={onClick}
    >
      <span className="relative flex size-[1.125rem] items-center justify-center">
        {showWaves ? (
          <>
            <span className="sheet-sync-wave" aria-hidden />
            <span className="sheet-sync-wave sheet-sync-wave--delay" aria-hidden />
          </>
        ) : null}
        <motion.span
          className={`relative z-[1] inline-flex${syncing && syncPercent != null ? " invisible" : ""}`}
          animate={
            reduceMotion || (syncing && syncPercent != null)
              ? false
              : { scale: sheetSaved ? 1.14 : syncing ? 1.06 : 1 }
          }
          transition={lnwSpringLayout}
        >
          <LucideGlyph
            icon={sheetSaved ? UiIcons.syncSaved : UiIcons.sync}
            size={iconSize}
            className={iconTone}
          />
        </motion.span>
        {syncing && syncPercent != null ? (
          <span
            className={`num pointer-events-none absolute left-1/2 top-1/2 z-[1] -translate-x-1/2 -translate-y-1/2 leading-none tracking-tight tabular-nums ${percentClass} ${percentTone}`}
          >
            {Math.round(syncPercent)}%
          </span>
        ) : null}
      </span>
    </GlassHintIconButton>
  );
}

export function ImportStackSheetUnsyncButton({
  unsyncing,
  unsyncPercent,
  disabled,
  onClick,
}: {
  unsyncing: boolean;
  unsyncPercent: number | null;
  disabled?: boolean;
  onClick: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const showWaves = unsyncing && !reduceMotion;
  const hint =
    unsyncing && unsyncPercent != null
      ? `กำลังยกเลิก… ${Math.round(unsyncPercent)}%`
      : unsyncing
        ? "กำลังยกเลิก…"
        : "ยกเลิกการบันทึกชุดนี้";
  const ariaLabel = unsyncing && unsyncPercent != null ? `กำลังยกเลิก ${unsyncPercent} เปอร์เซ็นต์` : "ยกเลิกการบันทึกชุดนี้";

  return (
    <GlassHintIconButton
      hint={hint}
      ariaLabel={ariaLabel}
      className={`import-stack-sheet-sync-btn glass-btn-danger${showWaves || unsyncing ? " overflow-visible" : ""}`}
      disabled={disabled || unsyncing}
      aria-busy={unsyncing}
      aria-valuenow={unsyncing && unsyncPercent != null ? unsyncPercent : undefined}
      aria-valuemin={unsyncing ? 0 : undefined}
      aria-valuemax={unsyncing ? 100 : undefined}
      onClick={onClick}
    >
      <span className="relative flex size-[1.125rem] items-center justify-center">
        {showWaves ? (
          <>
            <span className="sheet-sync-wave" aria-hidden />
            <span className="sheet-sync-wave sheet-sync-wave--delay" aria-hidden />
          </>
        ) : null}
        <m.span
          className={`relative z-[1] inline-flex${unsyncing && unsyncPercent != null ? " invisible" : ""}`}
          animate={reduceMotion || (unsyncing && unsyncPercent != null) ? false : { scale: unsyncing ? 1.06 : 1 }}
          transition={lnwSpringLayout}
        >
          <LucideGlyph icon={UiIcons.cloudOff} size={17} className="text-[var(--color-destructive)]" />
        </m.span>
        {unsyncing && unsyncPercent != null ? (
          <span className="num op-progress-pct--destructive pointer-events-none absolute left-1/2 top-1/2 z-[1] -translate-x-1/2 -translate-y-1/2 text-[0.6875rem] leading-none tracking-tight tabular-nums">
            {Math.round(unsyncPercent)}%
          </span>
        ) : null}
      </span>
    </GlassHintIconButton>
  );
}