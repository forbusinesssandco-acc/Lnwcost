"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  QuickCompareReadout,
  QuickCompareRankLabel,
  SaveVsBaselineReadout,
  qcRankShell,
  quickCompareReadoutClass,
} from "@/components/quick-compare-readout";
import { lnwSpringLayout } from "@/components/motion-provider";
import { focusRing } from "@/components/ui";

type CompareBaselineChoice = { rank: number; pct: string; amount: string };

export function QuickCompareRankBadge({
  place,
  of,
  savePctVsBaseline,
  saveAmountVsBaseline,
  compareBaselineRank,
  compareBaselineChoices,
  distinctRankCount,
  onCompareBaselineRank,
}: {
  place: number;
  of: number;
  savePctVsBaseline?: string | null;
  saveAmountVsBaseline?: string | null;
  compareBaselineRank?: number;
  compareBaselineChoices?: readonly CompareBaselineChoice[];
  distinctRankCount?: number;
  onCompareBaselineRank?: (rank: number) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!menuOpen) return;
    const onDoc = (event: MouseEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return;
      setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [menuOpen]);

  const multi = of > 1;
  const best = place === 1;
  const above = multi && place > 1;
  const tone = best ? "best" : above ? "above" : null;

  const hasSaveReadout =
    best && savePctVsBaseline && saveAmountVsBaseline && compareBaselineRank != null;
  const saveReadout = hasSaveReadout ? (
    <SaveVsBaselineReadout
      rank={compareBaselineRank}
      pct={savePctVsBaseline}
      amount={saveAmountVsBaseline}
    />
  ) : null;

  const distinctCount = distinctRankCount ?? 0;
  const canPickBaseline =
    hasSaveReadout &&
    distinctCount >= 3 &&
    onCompareBaselineRank != null &&
    compareBaselineRank != null;
  const baselineChoices = compareBaselineChoices ?? [];
  const menuChoices = baselineChoices.filter((choice) => choice.rank !== compareBaselineRank);

  const compareOptionClass = `home-import-compare-baseline-option glass-btn glass-btn-quiet spring qc-readout-field flex h-11 w-full shrink-0 flex-col items-center justify-center gap-0 rounded-2xl px-2 py-1.5 text-center text-xs leading-tight text-ink touch-manipulation tone-surface tone-surface--positive qc-readout--best`;

  if (canPickBaseline && menuChoices.length > 0) {
    return (
      <div ref={rootRef} className={`relative w-full ${menuOpen ? "z-40" : "z-10"}`}>
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={menuOpen}
          aria-label={`เลือกอันดับเปรียบเทียบ ถูกกว่าอันดับ ${compareBaselineRank} ${savePctVsBaseline} เปอร์เซ็นต์ (${saveAmountVsBaseline})`}
          className={`home-import-save-readout-trigger glass-btn glass-btn-quiet spring w-full touch-manipulation flex h-11 flex-col items-center justify-center ${quickCompareReadoutClass("best", true, qcRankShell)} ${focusRing} ${
            menuOpen ? "home-import-save-readout-trigger--open" : ""
          }`}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {saveReadout}
        </button>
        <AnimatePresence initial={false}>
          {menuOpen ? (
            <motion.div
              role="listbox"
              aria-label="เลือกอันดับเปรียบเทียบ"
              initial={reduceMotion ? false : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={reduceMotion ? { duration: 0 } : lnwSpringLayout}
              className="home-import-compare-baseline-menu-popover absolute right-0 bottom-full left-0 z-50 mb-1.5"
            >
              <div className="home-import-compare-baseline-menu flex w-full flex-col-reverse gap-1.5">
                {menuChoices.map(({ rank, pct, amount }) => (
                  <button
                    key={rank}
                    type="button"
                    role="option"
                    aria-selected={false}
                    aria-label={`ถูกกว่าอันดับ ${rank} ${pct} เปอร์เซ็นต์ (${amount})`}
                    className={`${compareOptionClass} ${focusRing}`}
                    onClick={() => {
                      onCompareBaselineRank(rank);
                      setMenuOpen(false);
                    }}
                  >
                    <SaveVsBaselineReadout rank={rank} pct={pct} amount={amount} />
                  </button>
                ))}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <QuickCompareReadout
      tone={tone}
      active={Boolean(tone)}
      shellClass={qcRankShell}
      className="h-11 items-center justify-center"
    >
      {saveReadout ?? <QuickCompareRankLabel place={place} of={of} />}
    </QuickCompareReadout>
  );
}