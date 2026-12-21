"use client";

import { PROJECT_COST_HEADERS } from "@/constants/projects";
import { ProjectCalcFormulaHint } from "@/components/project-calc-formula-hint";
import { SUMMARY_HINTS } from "@/lib/projects/expense-calc-hints";
import type { ProjectExpenseTotals } from "@/lib/projects/expense-rows";

export function ProjectExpenseSummary({ totals }: { totals: ProjectExpenseTotals | null }) {
  if (!totals) return null;

  return (
    <div
      className="flex min-w-0 flex-wrap items-end gap-x-2 gap-y-2"
      aria-label="สรุปยอดโปรเจกต์"
    >
      <SummaryField label={PROJECT_COST_HEADERS[6]!} value={totals.subtotal} hint={SUMMARY_HINTS.subtotal} />
      <SummaryField label={PROJECT_COST_HEADERS[8]!} value={totals.paid} hint={SUMMARY_HINTS.paid} />
      <SummaryField label="Vat 7%" value={totals.vat7} hint={SUMMARY_HINTS.vat7} />
      <SummaryField
        label="ยอดรวมหลังบวกเพิ่ม"
        value={totals.afterMarkup}
        hint={SUMMARY_HINTS.afterMarkup}
        emphasis
        wide
      />
      <SummaryField label={PROJECT_COST_HEADERS[10]} value={totals.markupOnly} hint={SUMMARY_HINTS.markupOnly} />
    </div>
  );
}

function SummaryField({
  label,
  value,
  emphasis,
  wide,
  hint,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
  wide?: boolean;
  hint?: string;
}) {
  return (
    <div
      className={`flex min-w-0 max-w-full shrink-0 flex-col items-center ${
        wide ? "w-[9.5rem] max-w-[10rem]" : "w-[7rem] max-w-[7.5rem]"
      }`}
    >
      <span className="mb-0.5 flex min-h-8 w-full items-end justify-center px-0.5 text-center text-xs leading-snug text-muted">
        {label}
      </span>
      <ProjectCalcFormulaHint formula={hint} wrapperClassName="flex w-full min-w-0 justify-center">
        <p
          className={`num flex min-h-[2.875rem] w-full max-w-full items-center justify-center px-0.5 text-center text-[0.8125rem] leading-[1.7] tabular-nums ${
            hint ? "cursor-help" : ""
          } ${emphasis ? "text-ink" : "text-ink"}`}
        >
          <span className="block max-w-full truncate">{value}</span>
        </p>
      </ProjectCalcFormulaHint>
    </div>
  );
}