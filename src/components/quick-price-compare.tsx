"use client";

import { Check, ChevronDown, Copy, Eraser, Minus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { Button, IconActionButton, SectionHead, TextInput, focusRing } from "@/components/ui";
import {
  analyzeQuickCompare,
  buildQuickCompareShareText,
  formatQuickCompareAmount,
  sanitizeDecimalFieldInput,
  type QuickCompareLine,
  type QuickCompareRowInput,
} from "@/lib/quick-compare";
import { formatBaht } from "@/utils/format";

const STORAGE_KEY = "lnwcost:quick-compare:v2";
const STORAGE_KEY_LEGACY = "lnwcost:quick-compare:v1";
const OPEN_KEY = "lnwcost:quick-compare:open";

function optionLetter(index: number): string {
  if (index >= 1 && index <= 26) return String.fromCharCode(64 + index);
  return String(index);
}

function newRow(index: number): QuickCompareRowInput {
  return {
    id: crypto.randomUUID(),
    name: optionLetter(index),
    totalPrice: "",
    quantity: "",
  };
}

function defaultRows(): QuickCompareRowInput[] {
  return [newRow(1), newRow(2), newRow(3)];
}

/** ชื่อเริ่มต้นเก่า "ตัวเลือก 1" → A, "ตัวเลือก 2" → B, … */
function migrateLegacyRowName(name: string, rowIndex: number): string {
  const trimmed = name.trim();
  const numbered = trimmed.match(/^ตัวเลือก\s*(\d+)$/);
  if (numbered) {
    const n = Number.parseInt(numbered[1]!, 10);
    if (n >= 1 && n <= 26) return optionLetter(n);
  }
  if (trimmed === "") return optionLetter(rowIndex);
  return name;
}

function parseStoredRows(raw: string): QuickCompareRowInput[] | null {
  try {
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) return null;
    const rows = data
      .map((item, index) => {
        if (!item || typeof item !== "object") return null;
        const row = item as Record<string, unknown>;
        if (typeof row.id !== "string") return null;
        const nameRaw = typeof row.name === "string" ? row.name : "";
        return {
          id: row.id,
          name: migrateLegacyRowName(nameRaw, index + 1),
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

const qcReadoutShell =
  "glass-chip qc-readout-field flex min-h-10 w-full max-w-full items-center rounded-2xl px-3 text-sm text-ink";

const qcReadout = `${qcReadoutShell} num justify-end text-right`;

const qcCompareReadout =
  "glass-chip qc-readout-field qc-compare-readout flex min-h-14 w-full max-w-full items-center justify-center rounded-2xl px-3 py-1.5 text-center text-sm leading-snug text-ink";

const qcNumField = "num min-h-10 text-right text-sm";

const qcColHead = "block w-full text-center text-sm text-ink sm:min-w-0 sm:justify-self-stretch";

const QC_GRID =
  "sm:grid sm:grid-cols-[minmax(0,9rem)_minmax(0,7rem)_minmax(0,6rem)_minmax(0,7.5rem)_minmax(0,10rem)_auto] sm:items-center sm:gap-x-2.5";

function UnitPriceCell({ line }: { line: QuickCompareLine | undefined }) {
  if (!line) return null;
  return <span className="truncate">{formatQuickCompareAmount(line.unitPrice)}</span>;
}

function compareToneClass(line: QuickCompareLine | undefined, multi: boolean): string {
  if (!line || !multi || !line.compareTone) return "";
  return `qc-readout--${line.compareTone}`;
}

function CompareCell({ line, multi }: { line: QuickCompareLine | undefined; multi: boolean }) {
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
        <span className="min-w-0 break-words">แพงกว่า {line.cheapestRefNames}</span>
        <span className="num">{line.pctAboveBest}%</span>
      </span>
    );
  }
  return null;
}

function loadStoredRows(): QuickCompareRowInput[] | null {
  const current = sessionStorage.getItem(STORAGE_KEY);
  if (current) {
    const parsed = parseStoredRows(current);
    if (parsed) return parsed;
  }
  const legacy = sessionStorage.getItem(STORAGE_KEY_LEGACY);
  if (!legacy) return null;
  const parsed = parseStoredRows(legacy);
  if (!parsed) return null;
  sessionStorage.removeItem(STORAGE_KEY_LEGACY);
  return parsed;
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

type CopyVisualPhase = "idle" | "check" | "revert";

function CopySummaryIcon({ phase }: { phase: CopyVisualPhase }) {
  const showCheck = phase === "check" || phase === "revert";
  const checkVisible = phase === "check";
  return (
    <span className="relative inline-flex size-4 items-center justify-center" aria-hidden>
      <LucideGlyph
        icon={Copy}
        size={17}
        className={`absolute text-ink transition-opacity duration-[850ms] ease-in-out motion-reduce:transition-none ${
          showCheck && checkVisible ? "opacity-0" : "opacity-100"
        }`}
      />
      <LucideGlyph
        icon={Check}
        size={17}
        className={`absolute text-emerald transition-opacity duration-[850ms] ease-in-out motion-reduce:transition-none ${
          checkVisible ? "opacity-100" : "opacity-0"
        }`}
      />
    </span>
  );
}

export function QuickPriceCompare({ anchored = false, open: openProp, onOpenChange }: QuickPriceCompareProps = {}) {
  const [rows, setRows] = useState<QuickCompareRowInput[]>(defaultRows);
  const [openInternal, setOpenInternal] = useState(false);
  const [ready, setReady] = useState(false);
  const [copyPhase, setCopyPhase] = useState<CopyVisualPhase>("idle");
  const copyTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const open = openProp ?? openInternal;
  useEffect(() => {
    const parsed = loadStoredRows();
    if (parsed) setRows(parsed);
    if (openProp === undefined) setOpenInternal(sessionStorage.getItem(OPEN_KEY) === "1");
    setReady(true);
  }, [openProp]);

  useEffect(() => {
    if (!ready) return;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
  }, [rows, ready]);

  useEffect(() => {
    return () => {
      copyTimersRef.current.forEach((timer) => clearTimeout(timer));
    };
  }, []);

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

  const clearRow = useCallback((id: string) => {
    setRows((prev) =>
      prev.map((row, i) =>
        row.id === id ? { ...row, name: optionLetter(i + 1), totalPrice: "", quantity: "" } : row,
      ),
    );
  }, []);

  const resetRows = useCallback(() => {
    const fresh = defaultRows();
    setRows(fresh);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
  }, []);

  const closeAndClear = useCallback(() => {
    resetRows();
    setExpanded(false);
  }, [resetRows, setExpanded]);

  const copySummary = useCallback(async () => {
    if (!showWinner) return;
    const text = buildQuickCompareShareText(rows, outcome);
    try {
      await navigator.clipboard.writeText(text);
      copyTimersRef.current.forEach((timer) => clearTimeout(timer));
      copyTimersRef.current = [];
      setCopyPhase("check");
      copyTimersRef.current.push(
        window.setTimeout(() => setCopyPhase("revert"), 1750),
        window.setTimeout(() => setCopyPhase("idle"), 3000),
      );
    } catch {
      /* keep copy icon */
    }
  }, [outcome, rows, showWinner]);

  const qcIconBtn =
    "glass-btn glass-btn-quiet flex size-9 shrink-0 items-center justify-center rounded-xl touch-manipulation disabled:opacity-40";
  const qcCopyBtn = `${qcIconBtn} rounded-lg`;

  if (anchored && !open) return null;

  const panel = open ? (
        <div
          id={anchored ? "home-quick-compare" : undefined}
          className="quick-compare-panel w-fit max-w-full space-y-4"
        >
          {anchored ? (
            <div className="flex items-start justify-between gap-2">
              <SectionHead icon={UiIcons.chart} title="เทียบเร็ว" />
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  aria-label="คัดลอกสรุป"
                  className={`${qcCopyBtn} ${focusRing}`}
                  disabled={!showWinner}
                  onClick={() => void copySummary()}
                >
                  <CopySummaryIcon phase={copyPhase} />
                </button>
                <button
                  type="button"
                  aria-label="หุบหน้าต่าง"
                  className={`${qcIconBtn} ${focusRing}`}
                  onClick={() => setExpanded(false)}
                >
                  <LucideGlyph icon={Minus} size={17} />
                </button>
                <button type="button" aria-label="ปิดและล้างข้อมูล" className={`${qcIconBtn} ${focusRing}`} onClick={closeAndClear}>
                  <LucideGlyph icon={X} size={17} />
                </button>
              </div>
            </div>
          ) : null}

          <ul className="w-fit max-w-full space-y-3 overflow-x-hidden" aria-label="ตัวเลือกราคา">
              <li className="sticky top-0 z-10 hidden w-fit list-none px-3 pb-1 max-sm:sr-only sm:block">
                <div className={`quick-compare-header ${QC_GRID} pb-1.5`}>
                  <span id="qc-h-name" className={`${qcColHead} text-left`}>
                    รายการ
                  </span>
                  <span id="qc-h-price" className={qcColHead}>
                    ราคารวม
                  </span>
                  <span id="qc-h-qty" className={qcColHead}>
                    จำนวน
                  </span>
                  <span className={qcColHead}>ราคา/หน่วย</span>
                  <span className={qcColHead}>เทียบแล้ว</span>
                  <span className="sm:col-start-6" aria-hidden />
                </div>
              </li>
              {rows.map((row, index) => {
                const line = outcome.lines.find((item) => item.id === row.id);
                const multiCompare = outcome.lines.length >= 2;
                return (
                  <li key={row.id} className="w-fit max-w-full px-3 sm:w-full sm:px-3">
                    <div className={`quick-compare-row flex w-fit max-w-full flex-col gap-3 ${QC_GRID}`}>
                      <TextInput
                      id={`qc-${row.id}-name`}
                      aria-labelledby="qc-h-name"
                      value={row.name}
                      onChange={(event) => updateRow(row.id, { name: event.target.value })}
                      placeholder="รายการ"
                      autoComplete="off"
                      aria-label="รายการ"
                      className="min-h-10 text-sm sm:col-start-1"
                    />
                    <TextInput
                      id={`qc-${row.id}-price`}
                      aria-labelledby="qc-h-price"
                      value={row.totalPrice}
                      onChange={(event) =>
                        updateRow(row.id, { totalPrice: sanitizeDecimalFieldInput(event.target.value) })
                      }
                      placeholder="0"
                      inputMode="decimal"
                      autoComplete="off"
                      aria-label="ราคารวม"
                      className={`${qcNumField} sm:col-start-2`}
                      onBlur={(event) =>
                        updateRow(row.id, { totalPrice: formatQuickCompareAmount(event.target.value) })
                      }
                    />
                    <TextInput
                      id={`qc-${row.id}-qty`}
                      aria-labelledby="qc-h-qty"
                      value={row.quantity}
                      onChange={(event) =>
                        updateRow(row.id, { quantity: sanitizeDecimalFieldInput(event.target.value) })
                      }
                      placeholder="0"
                      inputMode="decimal"
                      autoComplete="off"
                      aria-label="จำนวน"
                      className={`${qcNumField} sm:col-start-3`}
                      onBlur={(event) =>
                        updateRow(row.id, { quantity: formatQuickCompareAmount(event.target.value) })
                      }
                    />
                      <div
                        className={`${qcReadout} sm:col-start-4`}
                        aria-live="polite"
                        aria-readonly="true"
                        tabIndex={-1}
                      >
                        <UnitPriceCell line={line} />
                      </div>
                      <div
                        className={`${qcCompareReadout} ${compareToneClass(line, multiCompare)} sm:col-start-5`}
                        aria-live="polite"
                        aria-readonly="true"
                        tabIndex={-1}
                      >
                        <CompareCell line={line} multi={multiCompare} />
                      </div>
                    <div className="flex shrink-0 items-center justify-center gap-1 sm:col-start-6 sm:self-center">
                      <button
                        type="button"
                        className={`${qcIconBtn} ${focusRing}`}
                        aria-label={`ล้างข้อมูลแถว ${row.name || optionLetter(index + 1)}`}
                        onClick={() => clearRow(row.id)}
                      >
                        <LucideGlyph icon={Eraser} size={17} />
                      </button>
                      <button
                        type="button"
                        className={`${qcIconBtn} ${focusRing}`}
                        aria-label={`ลบแถว ${row.name || optionLetter(index + 1)}`}
                        disabled={rows.length <= 1}
                        onClick={() => removeRow(row.id)}
                      >
                        <LucideGlyph icon={Trash2} size={17} />
                      </button>
                    </div>
                    </div>
                  </li>
                );
              })}
          </ul>

          <Button
            type="button"
            variant="quiet"
            className="min-h-9 px-3 text-sm w-full sm:w-auto"
            onClick={addRow}
          >
            <span className="inline-flex items-center gap-1.5">
              <LucideGlyph icon={UiIcons.plus} size={16} />
              เพิ่มตัวเลือก
            </span>
          </Button>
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
        <Button
          type="button"
          variant="quiet"
          className="min-h-9 border-0 px-3 text-sm shadow-none w-full sm:w-auto"
          onClick={() => setExpanded(true)}
        >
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