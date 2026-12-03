"use client";

import { PROJECT_COST_HEADERS } from "@/constants/projects";
import type { ProjectExpenseTotals } from "@/lib/projects/expense-rows";

export function ProjectExpenseSummary({ totals }: { totals: ProjectExpenseTotals | null }) {
  if (!totals) return null;

  return (
    <div
      className="flex min-w-0 flex-wrap items-end gap-x-3 gap-y-2"
      aria-label="สรุปยอด Project"
    >
      <SummaryField label={PROJECT_COST_HEADERS[6]!} value={totals.subtotal} />
      <SummaryField label={PROJECT_COST_HEADERS[8]!} value={totals.paid} />
      <SummaryField label="Vat 7%" value={totals.vat7} />
      <SummaryField label="ยอดรวม" value={totals.grandTotal} emphasis />
    </div>
  );
}

function SummaryField({
  label,
  value,
  emphasis,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
}) {
  return (
    <div className="min-w-0 max-w-full w-[7.25rem] shrink-0">
      <span className="mb-0.5 flex min-h-8 w-full items-end justify-center text-center text-xs text-muted">
        {label}
      </span>
      <p
        className={`num flex min-h-[2.875rem] items-center justify-center truncate px-2 text-center text-[0.8125rem] leading-[1.7] tabular-nums ${
          emphasis ? "font-medium text-ink" : "text-ink"
        }`}
      >
        {value}
      </p>
    </div>
  );
}