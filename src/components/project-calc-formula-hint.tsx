"use client";

import type { ReactNode } from "react";
import { GlassHint, glassHintFormulaTooltipClass } from "@/components/glass-hint";

function formulaHintContent(text: string): ReactNode {
  const eq = text.indexOf(" = ");
  if (eq === -1) return text;
  const label = text.slice(0, eq).trim();
  const expr = text.slice(eq + 3).trim();
  return (
    <>
      <span className="block text-xs leading-snug text-muted">{label}</span>
      <span className="num mt-0.5 block whitespace-pre-wrap text-[0.8125rem] leading-snug tracking-wide text-ink">
        {expr}
      </span>
    </>
  );
}

/** Portaled glass tooltip for project expense formulas (matches import-stack hints). */
export function ProjectCalcFormulaHint({
  formula,
  children,
  wrapperClassName = "flex w-full min-w-0 justify-center",
}: {
  formula?: string;
  children: ReactNode;
  wrapperClassName?: string;
}) {
  const text = formula?.trim();
  if (!text) return <>{children}</>;
  return (
    <GlassHint
      hint={text}
      hintContent={formulaHintContent(text)}
      hintClassName={glassHintFormulaTooltipClass}
      wrapperClassName={wrapperClassName}
    >
      {children}
    </GlassHint>
  );
}