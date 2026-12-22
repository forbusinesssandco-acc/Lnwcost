"use client";

import { useReducedMotion } from "framer-motion";
import { lnwSpringLayout, motion } from "@/components/motion-provider";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { GlassHintIconButton } from "@/components/ui";

export function ImportStackSheetUnsyncButton({
  unsyncing,
  unsyncPercent,
  onClick,
  variant = "toolbar",
  disabled = false,
}: {
  unsyncing: boolean;
  unsyncPercent: number | null;
  onClick: () => void;
  disabled?: boolean;
  variant?: "toolbar" | "thumb";
}) {
  const reduceMotion = useReducedMotion();
  const dense = variant === "thumb";
  const iconSize = dense ? 14 : 17;
  const percentClass = dense ? "text-[10px]" : "text-[0.6875rem]";
  const showWaves = unsyncing && !reduceMotion;
  const hint =
    unsyncing && unsyncPercent != null
      ? `กำลังยกเลิก… ${Math.round(unsyncPercent)}%`
      : unsyncing
        ? "กำลังยกเลิก…"
        : "ยกเลิกการบันทึกชุดนี้";
  const ariaLabel =
    unsyncing && unsyncPercent != null ? `กำลังยกเลิก ${unsyncPercent} เปอร์เซ็นต์` : hint;

  return (
    <GlassHintIconButton
      hint={hint}
      ariaLabel={ariaLabel}
      className={`import-stack-sheet-sync-btn glass-btn-danger${showWaves || unsyncing ? " overflow-visible" : ""}${
        dense ? " !size-8 !min-h-8 !rounded-lg" : ""
      }`}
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
        <motion.span
          className={`relative z-[1] inline-flex${unsyncing && unsyncPercent != null ? " invisible" : ""}`}
          animate={reduceMotion || (unsyncing && unsyncPercent != null) ? false : { scale: unsyncing ? 1.06 : 1 }}
          transition={lnwSpringLayout}
        >
          <LucideGlyph icon={UiIcons.cloudOff} size={iconSize} className="text-[var(--color-destructive)]" />
        </motion.span>
        {unsyncing && unsyncPercent != null ? (
          <span
            className={`num op-progress-pct--destructive pointer-events-none absolute left-1/2 top-1/2 z-[1] -translate-x-1/2 -translate-y-1/2 leading-none tracking-tight tabular-nums ${percentClass}`}
          >
            {Math.round(unsyncPercent)}%
          </span>
        ) : null}
      </span>
    </GlassHintIconButton>
  );
}