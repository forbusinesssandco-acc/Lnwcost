"use client";

import { useReducedMotion } from "framer-motion";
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
  const percentClass = dense ? "text-[10px]" : "text-[11px]";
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
  const iconTone = syncing
    ? "text-[var(--emerald-ink-sync)]"
    : sheetSaved
      ? "text-[var(--ok)]"
      : "text-ink";
  const percentTone = syncing ? "text-[var(--emerald-ink-sync)]" : "text-[var(--emerald-ink)]";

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
            {syncPercent}%
          </span>
        ) : null}
      </span>
    </GlassHintIconButton>
  );
}