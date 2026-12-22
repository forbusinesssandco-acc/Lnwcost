"use client";

import { useEffect, useMemo, useState } from "react";
import { GlassHint } from "@/components/glass-hint";
import { LucideGlyph, UiIcons } from "@/components/icons";
import {
  THAI_MONTH_SHORT,
  THAI_WEEKDAY_SHORT,
  beYear,
  monthDayGrid,
  parseIsoDate,
  toIsoDate,
  todayIsoDate,
} from "@/lib/dates";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald";

type MonthView = { year: number; month: number };

function defaultView(iso: string): MonthView {
  const parsed = parseIsoDate(iso) ?? parseIsoDate(todayIsoDate());
  if (!parsed) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  }
  return { year: parsed.year, month: parsed.month };
}

function shiftMonth(view: MonthView, delta: number): MonthView {
  const date = new Date(view.year, view.month - 1 + delta, 1);
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
}

export function ThaiCalendarPopover({
  value,
  onSelect,
}: {
  value: string;
  onSelect: (iso: string) => void;
}) {
  const selected = parseIsoDate(value);
  const [view, setView] = useState<MonthView>(() => defaultView(value));

  useEffect(() => {
    queueMicrotask(() => { setView(defaultView(value)); });
  }, [value]);

  const cells = useMemo(() => monthDayGrid(view.year, view.month), [view.month, view.year]);
  const today = parseIsoDate(todayIsoDate());

  return (
    <div
      role="dialog"
      aria-label="เลือกวันที่"
      className="thai-calendar-popover w-[min(calc(100vw-1.5rem),20.5rem)] max-h-[min(24rem,70dvh)] overflow-y-auto rounded-2xl border border-[var(--line)] p-3"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <GlassHint hint="เดือนก่อนหน้า" wrapperClassName="shrink-0">
          <button
            type="button"
            className={`glass-btn flex size-9 shrink-0 items-center justify-center rounded-xl touch-manipulation ${focusRing}`}
            aria-label="เดือนก่อนหน้า"
            onClick={() => setView((current) => shiftMonth(current, -1))}
          >
            <LucideGlyph icon={UiIcons.chevronLeft} size={18} className="text-ink" />
          </button>
        </GlassHint>
        <p className="num min-w-0 flex-1 text-center text-sm text-ink">
          {THAI_MONTH_SHORT[view.month - 1]} {beYear(view.year)}
        </p>
        <GlassHint hint="เดือนถัดไป" wrapperClassName="shrink-0">
          <button
            type="button"
            className={`glass-btn flex size-9 shrink-0 items-center justify-center rounded-xl touch-manipulation ${focusRing}`}
            aria-label="เดือนถัดไป"
            onClick={() => setView((current) => shiftMonth(current, 1))}
          >
            <LucideGlyph icon={UiIcons.chevron} size={18} className="text-ink" />
          </button>
        </GlassHint>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center text-xs text-muted">
        {THAI_WEEKDAY_SHORT.map((label) => (
          <span key={label} className="py-1">
            {label}
          </span>
        ))}
      </div>
      <div className="mt-0.5 grid grid-cols-7 gap-0.5">
        {cells.map((day, index) => {
          if (day == null) return <span key={`empty-${index}`} className="thai-calendar-day" aria-hidden />;
          const iso = toIsoDate(view.year, view.month, day);
          const isSelected =
            selected?.year === view.year && selected.month === view.month && selected.day === day;
          const isToday =
            today?.year === view.year && today.month === view.month && today.day === day;
          return (
            <button
              key={`${view.year}-${view.month}-${day}`}
              type="button"
              className={`thai-calendar-day num glass-btn relative flex items-center justify-center rounded-none text-sm touch-manipulation ${
                isToday ? "thai-calendar-day--today" : ""
              } ${
                isSelected
                  ? "thai-calendar-day--selected text-[var(--emerald-ink)]"
                  : "text-ink"
              } ${focusRing}`}
              aria-label={`เลือกวันที่ ${day} ${THAI_MONTH_SHORT[view.month - 1]} ${beYear(view.year)}`}
              aria-pressed={isSelected}
              onClick={() => onSelect(iso)}
            >
              <span className="thai-calendar-day-num leading-none">{day}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}