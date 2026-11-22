"use client";

import { ChevronDown, ClipboardCopy, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { PriceTicket } from "@/components/price-ticket";
import { Button, Field, IconActionButton, SectionHead, TextInput, focusRing } from "@/components/ui";
import {
  analyzeQuickCompare,
  buildQuickCompareShareText,
  type QuickCompareRowInput,
} from "@/lib/quick-compare";
import { formatBaht } from "@/utils/format";

const STORAGE_KEY = "lnwcost:quick-compare:v1";
const OPEN_KEY = "lnwcost:quick-compare:open";

function newRow(index: number): QuickCompareRowInput {
  return {
    id: crypto.randomUUID(),
    name: `ตัวเลือก ${index}`,
    totalPrice: "",
    quantity: "",
  };
}

function defaultRows(): QuickCompareRowInput[] {
  return [newRow(1), newRow(2), newRow(3)];
}

function parseStoredRows(raw: string): QuickCompareRowInput[] | null {
  try {
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) return null;
    const rows = data
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const row = item as Record<string, unknown>;
        if (typeof row.id !== "string") return null;
        return {
          id: row.id,
          name: typeof row.name === "string" ? row.name : "",
          totalPrice: typeof row.totalPrice === "string" ? row.totalPrice : "",
          quantity: typeof row.quantity === "string" ? row.quantity : "",
        } satisfies QuickCompareRowInput;
      })
      .filter((row): row is QuickCompareRowInput => row !== null);
    return rows.length > 0 ? rows : null;
  } catch {
    return null;
  }
}

type QuickPriceCompareProps = {
  /** เปิดจากไอคอนหน้าหลัก — ไม่แสดงหัวพับ / ปุ่มใช้เทียบเร็ว */
  anchored?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export function useQuickCompareOpenState() {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setOpen(sessionStorage.getItem(OPEN_KEY) === "1");
    setReady(true);
  }, []);

  const setOpenPersisted = useCallback((next: boolean) => {
    setOpen(next);
    sessionStorage.setItem(OPEN_KEY, next ? "1" : "0");
  }, []);

  return { open, setOpen: setOpenPersisted, ready };
}

export function QuickPriceCompare({ anchored = false, open: openProp, onOpenChange }: QuickPriceCompareProps = {}) {
  const [rows, setRows] = useState<QuickCompareRowInput[]>(defaultRows);
  const [openInternal, setOpenInternal] = useState(false);
  const [ready, setReady] = useState(false);
  const [copyNote, setCopyNote] = useState<string | null>(null);

  const open = openProp ?? openInternal;

  useEffect(() => {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = parseStoredRows(stored);
      if (parsed) setRows(parsed);
    }
    if (openProp === undefined) setOpenInternal(sessionStorage.getItem(OPEN_KEY) === "1");
    setReady(true);
  }, [openProp]);

  useEffect(() => {
    if (!ready) return;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
  }, [rows, ready]);

  const setExpanded = useCallback(
    (next: boolean) => {
      if (openProp === undefined) setOpenInternal(next);
      onOpenChange?.(next);
      sessionStorage.setItem(OPEN_KEY, next ? "1" : "0");
    },
    [onOpenChange, openProp],
  );

  const outcome = useMemo(() => analyzeQuickCompare(rows), [rows]);
  const showWinner = outcome.winner && outcome.lines.length >= 2;

  const updateRow = useCallback((id: string, patch: Partial<QuickCompareRowInput>) => {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }, []);

  const addRow = useCallback(() => {
    setRows((prev) => [...prev, newRow(prev.length + 1)]);
  }, []);

  const removeRow = useCallback((id: string) => {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((row) => row.id !== id)));
  }, []);

  const copySummary = useCallback(async () => {
    if (!showWinner) return;
    const text = buildQuickCompareShareText(rows, outcome);
    try {
      await navigator.clipboard.writeText(text);
      setCopyNote("คัดลอกแล้ว");
    } catch {
      setCopyNote("คัดลอกไม่ได้");
    }
    window.setTimeout(() => setCopyNote(null), 2000);
  }, [outcome, rows, showWinner]);

  if (anchored && !open) return null;

  const panel = open ? (
        <div id={anchored ? "home-quick-compare" : undefined} className="space-y-4">
          {anchored ? <SectionHead icon={UiIcons.chart} title="เทียบเร็ว" /> : null}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="quiet"
              className="min-h-11 px-3 text-sm"
              disabled={!showWinner}
              onClick={() => void copySummary()}
            >
              <span className="inline-flex items-center gap-2">
                <LucideGlyph icon={ClipboardCopy} size={18} />
                คัดลอกสรุป
              </span>
            </Button>
            <Button type="button" variant="quiet" className="min-h-11 px-3 text-sm" onClick={() => setExpanded(false)}>
              หุบ
            </Button>
          </div>
          {copyNote ? <p className="text-sm text-muted">{copyNote}</p> : null}

          <ul className="space-y-3" aria-label="ตัวเลือกราคา">
            {rows.map((row, index) => {
              const line = outcome.lines.find((item) => item.id === row.id);
              return (
                <li key={row.id} className="glass-chip rounded-2xl border border-line p-3">
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
                    <Field label="ชื่อ">
                      <TextInput
                        value={row.name}
                        onChange={(event) => updateRow(row.id, { name: event.target.value })}
                        placeholder="ตัวเลือก"
                        autoComplete="off"
                      />
                    </Field>
                    <Field label="ราคารวม (บาท)">
                      <TextInput
                        value={row.totalPrice}
                        onChange={(event) => updateRow(row.id, { totalPrice: event.target.value })}
                        placeholder="0"
                        inputMode="decimal"
                        autoComplete="off"
                        className="num"
                      />
                    </Field>
                    <Field label="จำนวน">
                      <TextInput
                        value={row.quantity}
                        onChange={(event) => updateRow(row.id, { quantity: event.target.value })}
                        placeholder="0"
                        inputMode="decimal"
                        autoComplete="off"
                        className="num"
                      />
                    </Field>
                    <button
                      type="button"
                      className={`glass-btn glass-btn-quiet flex size-12 shrink-0 items-center justify-center rounded-2xl touch-manipulation disabled:opacity-40 ${focusRing}`}
                      aria-label={`ลบแถว ${row.name || index + 1}`}
                      disabled={rows.length <= 1}
                      onClick={() => removeRow(row.id)}
                    >
                      <LucideGlyph icon={Trash2} size={20} />
                    </button>
                  </div>
                  {line ? (
                    <p className="num mt-2 text-sm text-ink">
                      {formatBaht(line.unitPrice)} บาท/หน่วย
                      {!line.isBest && line.pctAboveBest ? (
                        <span className="text-muted"> — แพงกว่า {line.pctAboveBest}%</span>
                      ) : null}
                      {line.isBest && outcome.lines.length >= 2 ? (
                        <span className="text-muted"> — ถูกสุด</span>
                      ) : null}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>

          <Button type="button" variant="quiet" className="w-full sm:w-auto" onClick={addRow}>
            <span className="inline-flex items-center gap-2">
              <LucideGlyph icon={UiIcons.plus} size={18} />
              เพิ่มตัวเลือก
            </span>
          </Button>

          {showWinner && outcome.winner ? (
            <div className="grid gap-2 md:grid-cols-[1fr_auto] md:items-center">
              <p className="text-sm text-muted">
                ถูกสุด: <span className="text-ink">{outcome.winner.name}</span>
              </p>
              <PriceTicket
                price={outcome.winner.unitPrice}
                unit="หน่วย"
                tone="best"
                size="compact"
                embedded
                display={formatBaht(outcome.winner.unitPrice)}
              />
            </div>
          ) : (
            <p className="text-sm text-muted">กรอกอย่างน้อย 2 ตัวเลือกให้ครบ ราคารวมและจำนวน</p>
          )}
        </div>
  ) : null;

  if (anchored) {
    return <div className="space-y-3">{panel}</div>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <button
          type="button"
          className={`flex min-h-11 min-w-0 flex-1 items-start gap-2 rounded-2xl text-left touch-manipulation ${focusRing}`}
          aria-expanded={open}
          onClick={() => setExpanded(!open)}
        >
          <LucideGlyph
            icon={ChevronDown}
            size={22}
            className={`mt-0.5 shrink-0 text-ink transition-transform ${open ? "rotate-180" : ""}`}
          />
          <span className="min-w-0">
            <SectionHead icon={UiIcons.chart} title="เทียบเร็ว" />
          </span>
        </button>
        {!open && showWinner && outcome.winner ? (
          <p className="text-sm text-muted">
            ถูกสุด <span className="num text-ink">{formatBaht(outcome.winner.unitPrice)}</span> บาท/หน่วย
          </p>
        ) : null}
      </div>

      {!open ? (
        <Button type="button" variant="quiet" className="w-full sm:w-auto" onClick={() => setExpanded(true)}>
          ใช้เทียบเร็ว
        </Button>
      ) : (
        panel
      )}
    </div>
  );
}

export function QuickCompareOpenIcon({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <IconActionButton
      label="เทียบเร็ว"
      icon={UiIcons.chart}
      emphasis={open}
      aria-expanded={open}
      aria-controls="home-quick-compare"
      onClick={() => onOpenChange(!open)}
    />
  );
}