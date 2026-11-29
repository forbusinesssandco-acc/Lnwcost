"use client";

import type { HTMLAttributes, ReactNode } from "react";
import type { QuickCompareLine, QuickCompareTone } from "@/lib/quick-compare";

export const QC_GRID =
  "sm:grid sm:grid-cols-[minmax(0,9rem)_minmax(0,7rem)_minmax(0,6rem)_minmax(0,7.5rem)_minmax(0,10rem)_auto] sm:items-center sm:gap-x-2.5";

export const qcColHead = "block w-full text-center text-sm text-ink sm:min-w-0 sm:justify-self-stretch";

export const qcReadoutShell =
  "glass-chip qc-readout-field flex min-h-10 w-full max-w-full items-center rounded-2xl px-3 text-sm text-ink";

export const qcUnitReadout = `${qcReadoutShell} num justify-end text-right`;

export const qcCompareReadout =
  "glass-chip qc-readout-field qc-compare-readout flex min-h-14 w-full max-w-full items-center justify-center rounded-2xl px-3 py-1.5 text-center text-sm leading-snug";

export const qcRankShell =
  "qc-readout-field flex h-11 w-full rounded-2xl px-2 py-1.5 text-center text-xs leading-tight";

function toneSurface(tone: QuickCompareTone): string {
  const map = {
    best: "tone-surface--positive",
    tie: "tone-surface--warn",
    above: "tone-surface--danger",
  } as const;
  return `tone-surface ${map[tone]}`;
}

export function quickCompareReadoutClass(
  tone: QuickCompareTone | null | undefined,
  active: boolean,
  base = qcCompareReadout,
): string {
  if (!active || !tone) return base;
  return `${base} ${toneSurface(tone)} qc-readout--${tone}`;
}

export function QuickCompareLineBadge({
  line,
  multi,
}: {
  line: QuickCompareLine | undefined;
  multi: boolean;
}) {
  if (!line || !multi) return null;
  if (line.compareTone === "best") {
    if (line.tiedBestCount && line.tiedBestCount > 1) {
      return (
        <span className="flex min-w-0 w-full flex-col gap-0.5">
          <span>ถูกสุด</span>
          {line.tiedBestPeerNames ? <span>เท่า {line.tiedBestPeerNames}</span> : null}
        </span>
      );
    }
    return <span>ถูกสุด</span>;
  }
  if (line.compareTone === "above" && line.pctAboveBest && line.cheapestRefNames) {
    return (
      <span className="flex min-w-0 w-full flex-col gap-0.5">
        <span className="min-w-0 break-words">
          แพงกว่า {line.cheapestRefNames}{" "}
          <span className="num whitespace-nowrap">{line.pctAboveBest}%</span>
        </span>
      </span>
    );
  }
  return null;
}

export function SaveVsBaselineReadout({
  rank,
  pct,
  amount,
}: {
  rank: number;
  pct: string;
  amount: string;
}) {
  return (
    <span className="glass-btn-label flex w-full flex-col items-center gap-0">
      <span className="num whitespace-nowrap">
        ถูกกว่า #{rank} · {pct}%
      </span>
      <span className="num">({amount})</span>
    </span>
  );
}

export function QuickCompareRankLabel({ place, of }: { place: number; of: number }) {
  return <span>อันดับ {place}/{of}</span>;
}

export function QuickCompareReadout({
  tone,
  active,
  shellClass,
  className = "",
  children,
  ...rest
}: {
  tone?: QuickCompareTone | null;
  active?: boolean;
  shellClass?: string;
  className?: string;
  children: ReactNode;
} & HTMLAttributes<HTMLDivElement>) {
  const base = shellClass ?? qcCompareReadout;
  return (
    <div
      className={`${quickCompareReadoutClass(tone, Boolean(active), base)} ${className}`.trim()}
      {...rest}
    >
      {children}
    </div>
  );
}