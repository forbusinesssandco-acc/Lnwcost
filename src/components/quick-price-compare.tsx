"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { GlassHint } from "@/components/glass-hint";
import { FieldCalculator } from "@/components/field-calculator";
import { DeleteTrashGlyph, LucideGlyph, UiIcons } from "@/components/icons";
import {
  Button,
  EditableGroupNameInput,
  editableGroupNameFieldClass,
  FieldInlineError,
  GlassHintIconButton,
  SectionHead,
  TextInput,
  focusRing,
} from "@/components/ui";
import { useFieldInlineError } from "@/hooks/use-field-inline-error";
import { validateHomeImportGroupName } from "@/lib/home-import/group-name-validation";
import { QuickCompareDialogShell } from "@/components/quick-compare-dialog-shell";
import {
  QC_GRID,
  QuickCompareLineBadge,
  QuickCompareReadout,
  qcColHead,
  qcCompareReadout,
  qcUnitReadout,
} from "@/components/quick-compare-readout";
import {
  analyzeQuickCompare,
  applyQuickCompareVatToRows,
  buildQuickCompareShareText,
  normalizeQuickCompareSessionVatRows,
  formatQuickCompareAmount,
  formatQuickCompareFieldInput,
  validateQuickCompareDecimalField,
  type QuickCompareRowInput,
} from "@/lib/quick-compare";
import { formatBaht } from "@/utils/format";
import { useApp } from "@/components/app-state";
import {
  defaultQuickCompareRows,
  loadStoredQuickCompareSession,
  quickCompareOpenStorageKey,
  saveQuickCompareSession,
} from "@/components/quick-price-compare-session";

export {
  QuickCompareOpenIcon,
  defaultQuickCompareRows,
  resetQuickCompareVatToggleInSession,
  saveQuickCompareSession,
  useQuickCompareOpenState,
} from "@/components/quick-price-compare-session";

const QC_FIELD_ORDER = ["name", "price", "qty"] as const;

type QuickCompareRowFieldErrors = { totalPrice?: string | null; quantity?: string | null };

function qcInlineErrorId(rowId: string, field: "totalPrice" | "quantity") {
  return `qc-${rowId}-${field}-error`;
}

function subscribeQcMobile(onChange: () => void) {
  const mq = window.matchMedia("(max-width: 767px)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function readQcMobile() {
  return window.matchMedia("(max-width: 767px)").matches;
}

function focusQuickCompareNeighbor(current: HTMLInputElement, key: string) {
  const match = current.id.match(/^qc-(.+)-(name|price|qty)$/);
  if (!match) return false;
  const col = QC_FIELD_ORDER.indexOf(match[2] as (typeof QC_FIELD_ORDER)[number]);
  if (col < 0) return false;

  const allSelected =
    current.selectionStart === 0 && current.selectionEnd === current.value.length;
  const caretAtStart = current.selectionStart === 0 && current.selectionEnd === 0;
  const caretAtEnd =
    current.selectionStart === current.value.length && current.selectionEnd === current.value.length;
  let nextCol = col;
  let rowDelta = 0;
  if (key === "ArrowLeft") {
    if (!allSelected && !caretAtStart) return false;
    nextCol -= 1;
  } else if (key === "ArrowRight") {
    if (!allSelected && !caretAtEnd) return false;
    nextCol += 1;
  } else if (key === "ArrowUp") {
    rowDelta = -1;
  } else if (key === "ArrowDown") {
    rowDelta = 1;
  } else {
    return false;
  }
  if (nextCol < 0 || nextCol >= QC_FIELD_ORDER.length) return false;

  const list = current.closest("ul");
  const row = current.closest("li");
  if (!list || !row) return false;
  const rows = [...list.querySelectorAll("li")].filter((item) => item.querySelector("input"));
  const rowIndex = rows.indexOf(row);
  const nextRow = rows[rowIndex + rowDelta];
  if (!nextRow) return false;
  const target = nextRow.querySelector<HTMLInputElement>(`input[id$="-${QC_FIELD_ORDER[nextCol]}"]`);
  if (!target) return false;
  target.focus();
  target.select();
  return true;
}

function optionLetter(index: number): string {
  if (index >= 1 && index <= 26) return String.fromCharCode(64 + index);
  return String(index);
}

const qcNumField = "num min-h-10 text-right text-sm !pl-11";

type CalcTarget = {
  rowId: string;
  field: "totalPrice" | "quantity";
  anchor: HTMLElement;
};

function CalcTrigger({
  open,
  label,
  onToggle,
}: {
  open: boolean;
  label: string;
  onToggle: (anchor: HTMLElement) => void;
}) {
  return (
    <GlassHint hint={label} wrapperClassName="!absolute top-1/2 left-0.5 z-10">
      <button
        type="button"
        data-qc-calc-trigger=""
        aria-label={label}
        aria-expanded={open}
        className={`glass-btn flex size-11 -translate-y-1/2 items-center justify-center rounded-xl ${focusRing}`}
        style={{
          color: open ? "var(--ink)" : "var(--muted)",
          opacity: open ? 1 : 0.55,
        }}
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          const anchor = event.currentTarget.closest("[data-qc-calc-anchor]");
          if (anchor instanceof HTMLElement) onToggle(anchor);
        }}
      >
        <LucideGlyph icon={UiIcons.calculator} size={16} />
      </button>
    </GlassHint>
  );
}

function newRow(index: number): QuickCompareRowInput {
  return {
    id: crypto.randomUUID(),
    name: optionLetter(index),
    totalPrice: "",
    quantity: "",
  };
}

type QuickPriceCompareProps = {
  /** เปิดจากไอคอนหน้าหลัก — ไม่แสดงหัวพับ / ปุ่มใช้เทียบเร็ว */
  anchored?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** ปิดโดยไม่กดถังขยะ — ส่งข้อมูลไปกลุ่มนำเข้าหน้าแรก */
  onPromoteRows?: (
    rows: QuickCompareRowInput[],
    groupName: string,
    options: { addVatOnPromote: boolean },
  ) => void | Promise<void>;
  /** ให้ overlay ภายนอกปิดผ่านเส้นทางเดียวกับปุ่มหุบ */
  closeRef?: { current: () => void };
};

type CopyVisualPhase = "idle" | "check" | "revert";

function CopySummaryIcon({ phase }: { phase: CopyVisualPhase }) {
  const showCheck = phase === "check" || phase === "revert";
  const checkVisible = phase === "check";
  return (
    <span className="relative inline-flex size-4 items-center justify-center" aria-hidden>
      <LucideGlyph
        icon={UiIcons.copy}
        size={17}
        className={`absolute text-ink transition-opacity duration-[850ms] ease-in-out motion-reduce:transition-none ${
          showCheck && checkVisible ? "opacity-0" : "opacity-100"
        }`}
      />
      <LucideGlyph
        icon={UiIcons.check}
        size={17}
        className={`absolute text-emerald transition-opacity duration-[850ms] ease-in-out motion-reduce:transition-none ${
          checkVisible ? "opacity-100" : "opacity-0"
        }`}
      />
    </span>
  );
}

export function QuickPriceCompare({
  anchored = false,
  open: openProp,
  onOpenChange,
  onPromoteRows,
  closeRef,
}: QuickPriceCompareProps = {}) {
  const accountId = useApp().accountId;
  const [rows, setRows] = useState<QuickCompareRowInput[]>(defaultQuickCompareRows);
  const [groupName, setGroupName] = useState("");
  const [groupNameDraft, setGroupNameDraft] = useState("");
  const [groupNameEditing, setGroupNameEditing] = useState(false);
  const [groupNameError, setGroupNameError] = useState<string | null>(null);
  const groupNameA11y = useFieldInlineError();
  const [rowFieldErrors, setRowFieldErrors] = useState<Record<string, QuickCompareRowFieldErrors>>({});
  const [addVatOnPromote, setAddVatOnPromote] = useState(false);
  const [rowTotalsIncludeVat, setRowTotalsIncludeVat] = useState(false);
  const [openInternal, setOpenInternal] = useState(false);
  const [ready, setReady] = useState(false);
  const [copyPhase, setCopyPhase] = useState<CopyVisualPhase>("idle");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmRemoveRowId, setConfirmRemoveRowId] = useState<string | null>(null);
  const [calc, setCalc] = useState<CalcTarget | null>(null);
  const copyTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const skipPromoteRef = useRef(false);
  const rowsRef = useRef(rows);
  const groupNameRef = useRef(groupName);
  const addVatOnPromoteRef = useRef(addVatOnPromote);
  const rowTotalsIncludeVatRef = useRef(rowTotalsIncludeVat);
  const sessionHydratedRef = useRef(false);
  useLayoutEffect(() => {
    rowsRef.current = rows;
    groupNameRef.current = groupName;
    addVatOnPromoteRef.current = addVatOnPromote;
    rowTotalsIncludeVatRef.current = rowTotalsIncludeVat;
  }, [addVatOnPromote, groupName, rowTotalsIncludeVat, rows]);

  const open = openProp ?? openInternal;

  useEffect(() => {
    if (!open) queueMicrotask(() => setCalc(null));
  }, [open]);
  const applyStoredSession = useCallback(() => {
    const parsed = loadStoredQuickCompareSession(accountId);
    if (parsed) {
      const normalized = normalizeQuickCompareSessionVatRows(
        parsed.rows,
        parsed.addVatOnPromote === true,
        parsed.rowTotalsIncludeVat === true,
      );
      if (normalized.changed) {
        saveQuickCompareSession(accountId, {
          rows: normalized.rows,
          groupName: parsed.groupName,
          addVatOnPromote: normalized.addVatOnPromote,
          rowTotalsIncludeVat: normalized.rowTotalsIncludeVat,
        });
      }
      setRows(normalized.rows);
      setGroupName(parsed.groupName);
      setGroupNameDraft(parsed.groupName);
      setAddVatOnPromote(normalized.addVatOnPromote);
      setRowTotalsIncludeVat(normalized.rowTotalsIncludeVat);
    }
    sessionHydratedRef.current = true;
  }, [accountId]);

  useEffect(() => {
    queueMicrotask(() => {
      applyStoredSession();
      if (openProp === undefined) setOpenInternal(sessionStorage.getItem(quickCompareOpenStorageKey(accountId)) === "1");
      setReady(true);
    });
  }, [accountId, applyStoredSession, openProp]);

  useEffect(() => {
    if (!open || !ready) return;
    queueMicrotask(() => applyStoredSession());
  }, [open, ready, applyStoredSession]);

  useEffect(() => {
    if (!ready || !sessionHydratedRef.current) return;
    saveQuickCompareSession(accountId, { rows, groupName, addVatOnPromote, rowTotalsIncludeVat });
  }, [accountId, addVatOnPromote, groupName, rowTotalsIncludeVat, rows, ready]);

  useEffect(() => {
    return () => {
      copyTimersRef.current.forEach((timer) => clearTimeout(timer));
    };
  }, []);

  const promoteCurrentRows = useCallback(() => {
    if (!anchored || !onPromoteRows || skipPromoteRef.current) return;
    const current = rowsRef.current;
    const outcome = analyzeQuickCompare(current);
    if (outcome.lines.length === 0) return;
    const name = groupNameRef.current.trim();
    void Promise.resolve(
      onPromoteRows(current, name, { addVatOnPromote: addVatOnPromoteRef.current }),
    ).then(() => {
      const fresh = defaultQuickCompareRows();
      setRows(fresh);
      setGroupName("");
      setGroupNameDraft("");
      setAddVatOnPromote(false);
      setRowTotalsIncludeVat(false);
      saveQuickCompareSession(accountId, {
        rows: fresh,
        groupName: "",
        addVatOnPromote: false,
        rowTotalsIncludeVat: false,
      });
    });
  }, [accountId, anchored, onPromoteRows]);

  const setExpanded = useCallback(
    (next: boolean) => {
      const wasOpen = openProp ?? openInternal;
      if (!next && wasOpen) promoteCurrentRows();
      if (!next) skipPromoteRef.current = false;
      if (openProp === undefined) setOpenInternal(next);
      onOpenChange?.(next);
      sessionStorage.setItem(quickCompareOpenStorageKey(accountId), next ? "1" : "0");
    },
    [accountId, onOpenChange, openInternal, openProp, promoteCurrentRows],
  );

  useEffect(() => {
    if (!closeRef) return;
    closeRef.current = () => setExpanded(false);
  }, [closeRef, setExpanded]);

  const outcome = useMemo(() => analyzeQuickCompare(rows), [rows]);
  const showWinner = outcome.winner && outcome.lines.length >= 2;
  const qcMobile = useSyncExternalStore(subscribeQcMobile, readQcMobile, () => false);

  const toggleAddVatOnPromote = useCallback(() => {
    const on = rowTotalsIncludeVatRef.current;
    const next = !on;
    rowTotalsIncludeVatRef.current = next;
    addVatOnPromoteRef.current = next;
    setAddVatOnPromote(next);
    setRowTotalsIncludeVat(next);
    setRows((prev) => applyQuickCompareVatToRows(prev, next, { rowsAlreadyIncludeVat: on }));
  }, []);

  const updateRow = useCallback((id: string, patch: Partial<QuickCompareRowInput>) => {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }, []);

  const toggleCalc = useCallback((rowId: string, field: CalcTarget["field"], anchor: HTMLElement) => {
    setCalc((prev) => (prev?.rowId === rowId && prev.field === field ? null : { rowId, field, anchor }));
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
    const fresh = defaultQuickCompareRows();
    setRows(fresh);
    setGroupName("");
    setGroupNameDraft("");
    setAddVatOnPromote(false);
    setRowTotalsIncludeVat(false);
    saveQuickCompareSession(accountId, {
      rows: fresh,
      groupName: "",
      addVatOnPromote: false,
      rowTotalsIncludeVat: false,
    });
  }, [accountId]);

  function commitGroupName() {
    const trimmed = groupNameDraft.trim();
    setGroupNameDraft(trimmed);
    setGroupName(trimmed);
    setGroupNameError(validateHomeImportGroupName(trimmed));
  }

  function patchRowFieldError(rowId: string, field: keyof QuickCompareRowFieldErrors, message: string | null) {
    setRowFieldErrors((prev) => {
      const nextRow = { ...prev[rowId], [field]: message };
      if (!nextRow.totalPrice && !nextRow.quantity) {
        const rest = { ...prev };
        delete rest[rowId];
        return rest;
      }
      return { ...prev, [rowId]: nextRow };
    });
  }

  const discardSession = useCallback(() => {
    skipPromoteRef.current = true;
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
        setTimeout(() => setCopyPhase("revert"), 1750),
        setTimeout(() => setCopyPhase("idle"), 3000),
      );
    } catch {
      /* keep copy icon */
    }
  }, [outcome, rows, showWinner]);

  if (anchored && !open) return null;

  const multiCompare = outcome.lines.length >= 2;
  const pricePlaceholder = qcMobile ? "ราคารวม" : "0";
  const qtyPlaceholder = qcMobile ? "จำนวน" : "0";

  const mobileCompareSummary =
    outcome.lines.length > 0 ? (
      <div className="quick-compare-mobile-summary mt-3 border-t border-[var(--line)] pt-3 sm:hidden" aria-label="สรุปเทียบราคา">
        {outcome.lines.map((line) => (
          <QuickCompareReadout
            key={line.id}
            shellClass={qcCompareReadout}
            tone={line.compareTone}
            active={multiCompare}
            className="qc-mobile-summary-card min-h-0 px-2 py-2.5"
          >
            <div className="flex w-full min-w-0 flex-col items-center gap-1 text-center text-sm">
              <span className="max-w-full truncate">{line.name}</span>
              <div className="flex flex-col items-center gap-0.5">
                <span className="text-xs text-muted">ราคา/หน่วย</span>
                <span className="num text-ink">{formatQuickCompareAmount(line.unitPrice)}</span>
              </div>
              {multiCompare ? (
                <p className="qc-mobile-summary-badge m-0 w-full text-xs leading-snug">
                  <QuickCompareLineBadge line={line} multi={multiCompare} />
                </p>
              ) : null}
            </div>
          </QuickCompareReadout>
        ))}
      </div>
    ) : null;

  const compareTable = (
    <ul className="w-full min-w-0 max-w-full space-y-3" aria-label="ตัวเลือกราคา">
      <li className="sticky top-0 z-10 hidden w-full min-w-0 list-none px-3 pb-1 max-sm:sr-only sm:block">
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
        const rowErrors = rowFieldErrors[row.id];
        const priceError = rowErrors?.totalPrice;
        const qtyError = rowErrors?.quantity;
        const priceErrorId = qcInlineErrorId(row.id, "totalPrice");
        const qtyErrorId = qcInlineErrorId(row.id, "quantity");
        return (
          <li key={row.id} className="w-full min-w-0 max-w-full px-0 sm:px-3">
            <div className={`quick-compare-row flex w-full min-w-0 max-w-full flex-col gap-3 ${QC_GRID}`}>
              <TextInput
                id={`qc-${row.id}-name`}
                aria-labelledby="qc-h-name"
                onKeyDown={(event) => {
                  if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
                  if (focusQuickCompareNeighbor(event.currentTarget, event.key)) event.preventDefault();
                }}
                value={row.name}
                onChange={(event) => updateRow(row.id, { name: event.target.value })}
                placeholder="รายการ"
                autoComplete="off"
                aria-label="รายการ"
                className="qc-row-name min-h-10 text-sm sm:col-start-1"
              />
              <div
                className="qc-row-price relative min-w-0 sm:col-start-2"
                data-qc-calc-anchor=""
              >
                <TextInput
                  id={`qc-${row.id}-price`}
                  aria-labelledby="qc-h-price"
                  aria-invalid={priceError ? true : undefined}
                  aria-describedby={priceError ? priceErrorId : undefined}
                  onKeyDown={(event) => {
                    if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
                    if (focusQuickCompareNeighbor(event.currentTarget, event.key)) event.preventDefault();
                  }}
                  value={row.totalPrice}
                  onChange={(event) => {
                    updateRow(row.id, { totalPrice: formatQuickCompareFieldInput(event.target.value) });
                    if (priceError) patchRowFieldError(row.id, "totalPrice", null);
                  }}
                  placeholder={pricePlaceholder}
                  inputMode="decimal"
                  autoComplete="off"
                  aria-label="ราคารวม"
                  className={`${qcNumField} qc-field-hint`}
                  onBlur={(event) => {
                    const raw = event.target.value;
                    updateRow(row.id, { totalPrice: formatQuickCompareAmount(raw) });
                    patchRowFieldError(row.id, "totalPrice", validateQuickCompareDecimalField(raw));
                  }}
                />
                <FieldInlineError id={priceErrorId} className="max-w-full">
                  {priceError}
                </FieldInlineError>
                <CalcTrigger
                  open={calc?.rowId === row.id && calc.field === "totalPrice"}
                  label="คำนวณราคารวม"
                  onToggle={(anchor) => toggleCalc(row.id, "totalPrice", anchor)}
                />
              </div>
              <div className="qc-row-qty relative min-w-0 sm:col-start-3" data-qc-calc-anchor="">
                <TextInput
                  id={`qc-${row.id}-qty`}
                  aria-labelledby="qc-h-qty"
                  aria-invalid={qtyError ? true : undefined}
                  aria-describedby={qtyError ? qtyErrorId : undefined}
                  onKeyDown={(event) => {
                    if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
                    if (focusQuickCompareNeighbor(event.currentTarget, event.key)) event.preventDefault();
                  }}
                  value={row.quantity}
                  onChange={(event) => {
                    updateRow(row.id, { quantity: formatQuickCompareFieldInput(event.target.value) });
                    if (qtyError) patchRowFieldError(row.id, "quantity", null);
                  }}
                  placeholder={qtyPlaceholder}
                  inputMode="decimal"
                  autoComplete="off"
                  aria-label="จำนวน"
                  className={`${qcNumField} qc-field-hint`}
                  onBlur={(event) => {
                    const raw = event.target.value;
                    updateRow(row.id, { quantity: formatQuickCompareAmount(raw) });
                    patchRowFieldError(row.id, "quantity", validateQuickCompareDecimalField(raw));
                  }}
                />
                <FieldInlineError id={qtyErrorId} className="max-w-full">
                  {qtyError}
                </FieldInlineError>
                <CalcTrigger
                  open={calc?.rowId === row.id && calc.field === "quantity"}
                  label="คำนวณจำนวน"
                  onToggle={(anchor) => toggleCalc(row.id, "quantity", anchor)}
                />
              </div>
              <QuickCompareReadout
                shellClass={qcUnitReadout}
                className="qc-row-unit max-sm:hidden sm:col-start-4"
                aria-live="polite"
                aria-readonly="true"
                tabIndex={-1}
              >
                {line ? (
                  <span className="truncate num">{formatQuickCompareAmount(line.unitPrice)}</span>
                ) : null}
              </QuickCompareReadout>
              <QuickCompareReadout
                tone={line?.compareTone}
                active={multiCompare}
                className="qc-row-compare max-sm:hidden sm:col-start-5"
                aria-live="polite"
                aria-readonly="true"
                tabIndex={-1}
              >
                <QuickCompareLineBadge line={line} multi={multiCompare} />
              </QuickCompareReadout>
              <div className="qc-row-actions flex shrink-0 items-center justify-end gap-1 sm:col-start-6 sm:w-auto sm:justify-center sm:self-center">
                <GlassHintIconButton
                  hint="ล้างแถว"
                  ariaLabel={`ล้างข้อมูลแถว ${row.name || optionLetter(index + 1)}`}
                  className={`!size-9 rounded-xl ${focusRing}`}
                  onClick={() => clearRow(row.id)}
                >
                  <LucideGlyph icon={UiIcons.eraser} size={17} />
                </GlassHintIconButton>
                <GlassHintIconButton
                  hint="ลบแถว"
                  ariaLabel={`ลบแถว ${row.name || optionLetter(index + 1)}`}
                  className={`!size-9 rounded-xl glass-btn-danger ${focusRing}`}
                  disabled={rows.length <= 1}
                  onClick={() => setConfirmRemoveRowId(row.id)}
                >
                  <DeleteTrashGlyph size={17} />
                </GlassHintIconButton>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );

  const compareBody = (
    <>
      {compareTable}
      {mobileCompareSummary}
    </>
  );

  const addRowFooter = (
    <Button type="button" variant="quiet" className="min-h-9 px-3 text-sm w-full sm:w-auto" onClick={addRow}>
      <span className="inline-flex items-center gap-1.5">
        <LucideGlyph icon={UiIcons.plus} size={16} />
        เพิ่มตัวเลือก
      </span>
    </Button>
  );

  const panel = (
    anchored ? (
      <QuickCompareDialogShell
        id="home-quick-compare"
        header={
          <div className="flex items-center justify-between gap-2">
              <div className="relative z-10 flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1.5">
                <span className="inline-flex shrink-0 text-ink" aria-hidden>
                  <LucideGlyph icon={UiIcons.quickCompare} size={22} />
                </span>
                <EditableGroupNameInput
                  value={groupNameDraft}
                  onChange={(event) => {
                    setGroupNameDraft(event.target.value);
                    if (groupNameError) setGroupNameError(null);
                  }}
                  {...groupNameA11y.ariaForError(groupNameError)}
                  onFocus={(event) => {
                    setGroupNameEditing(true);
                    event.currentTarget.select();
                  }}
                  onBlur={() => {
                    commitGroupName();
                    setGroupNameEditing(false);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      event.currentTarget.blur();
                    }
                    if (event.key === "Escape") {
                      setGroupNameDraft(groupName);
                      event.currentTarget.blur();
                    }
                  }}
                  placeholder="ตั้งชื่อ"
                  aria-label="ชื่อกลุ่มเทียบเร็ว"
                  className={editableGroupNameFieldClass(groupNameEditing)}
                />
                {groupNameError ? (
                  <FieldInlineError id={groupNameA11y.errorId} className="w-full basis-full">
                    {groupNameError}
                  </FieldInlineError>
                ) : null}
                <GlassHint
                  hint="กรอกราคายังไม่รวม VAT — หน้าหลักจะแสดงยอดบวก VAT 7%"
                  wrapperClassName="shrink-0"
                >
                  <button
                    type="button"
                    aria-pressed={addVatOnPromote}
                    aria-label="ราคาบวก Vat 7%"
                    className={`spring min-h-9 shrink-0 touch-manipulation rounded-xl px-2.5 text-xs ${
                      addVatOnPromote
                        ? "glass-chip tone-surface tone-surface--positive text-emerald"
                        : `glass-chip tone-surface tone-surface--neutral text-muted ${focusRing}`
                    }`}
                    onClick={toggleAddVatOnPromote}
                  >
                    {addVatOnPromote ? "บวก Vat 7%" : "ราคาบวก Vat"}
                  </button>
                </GlassHint>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <GlassHintIconButton
                  hint="คัดลอกสรุป"
                  ariaLabel="คัดลอกสรุป"
                  className={`!size-9 rounded-lg ${focusRing}`}
                  disabled={!showWinner}
                  onClick={() => void copySummary()}
                >
                  <CopySummaryIcon phase={copyPhase} />
                </GlassHintIconButton>
                <GlassHintIconButton
                  hint="ลบและไม่บันทึก"
                  ariaLabel="ลบและไม่บันทึก"
                  className={`!size-9 rounded-xl glass-btn-danger ${focusRing}`}
                  onClick={() => setConfirmDiscard(true)}
                >
                  <DeleteTrashGlyph size={17} />
                </GlassHintIconButton>
                <GlassHintIconButton
                  hint="หุบ"
                  ariaLabel="หุบ กลับหน้าหลัก"
                  className={`!size-9 rounded-xl ${focusRing}`}
                  onClick={() => setExpanded(false)}
                >
                  <LucideGlyph icon={UiIcons.minus} size={17} />
                </GlassHintIconButton>
              </div>
          </div>
        }
        footer={addRowFooter}
      >
        {compareBody}
      </QuickCompareDialogShell>
    ) : (
      <div className="quick-compare-panel w-full min-w-0 max-w-full space-y-4">
        {compareBody}
        {addRowFooter}
      </div>
    )
  );

  const discardConfirmDialog = (
    <ConfirmDialog
      open={confirmDiscard}
      onDismiss={() => setConfirmDiscard(false)}
      title="ลบที่กรอกไว้?"
      confirmLabel="ลบ"
      onConfirm={() => {
        setConfirmDiscard(false);
        discardSession();
      }}
    />
  );

  const removeRowConfirmDialog = (
    <ConfirmDialog
      open={confirmRemoveRowId != null}
      onDismiss={() => setConfirmRemoveRowId(null)}
      title="ลบตัวเลือกนี้?"
      confirmLabel="ลบ"
      onConfirm={() => {
        if (confirmRemoveRowId) removeRow(confirmRemoveRowId);
        setConfirmRemoveRowId(null);
      }}
    />
  );

  const calcRow = calc ? rows.find((row) => row.id === calc.rowId) : null;
  const calcPopover =
    calc && calcRow ? (
      <FieldCalculator
        key={`${calc.rowId}-${calc.field}`}
        anchor={calc.anchor}
        seed={calcRow[calc.field]}
        onClose={() => setCalc(null)}
        onCommit={(value) => {
          updateRow(calc.rowId, { [calc.field]: formatQuickCompareAmount(value) });
        }}
      />
    ) : null;

  if (anchored) {
    return (
      <>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">{panel}</div>
        {calcPopover}
        {discardConfirmDialog}
        {removeRowConfirmDialog}
      </>
    );
  }

  return (
    <>
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <button
          type="button"
          className={`flex min-h-11 min-w-0 flex-1 items-start gap-2 rounded-2xl text-left touch-manipulation ${focusRing}`}
          aria-expanded={open}
          onClick={() => setExpanded(!open)}
        >
          <LucideGlyph
            icon={UiIcons.chevronDown}
            size={22}
            className={`mt-0.5 shrink-0 text-ink transition-transform duration-[var(--motion-pop-ms)] [transition-timing-function:var(--motion-ease-out)] ${open ? "rotate-180" : ""}`}
          />
          <span className="min-w-0">
            <SectionHead icon={UiIcons.quickCompare} title="เทียบเร็ว" />
          </span>
        </button>
        {!open && showWinner && outcome.winner ? (
          <p className="text-sm text-muted">
            ถูกสุด <span className="num text-ink">{formatBaht(outcome.winner.unitPrice)}</span> บาท/หน่วย
          </p>
        ) : null}
      </div>

      <div className="lnw-fold" data-open={open ? "false" : "true"}>
        <div className="lnw-fold-inner">
          <Button
            type="button"
            variant="quiet"
            className="min-h-9 border-0 px-3 text-sm shadow-none w-full sm:w-auto"
            onClick={() => setExpanded(true)}
          >
            ใช้เทียบเร็ว
          </Button>
        </div>
      </div>
      <div className="lnw-fold" data-open={open ? "true" : "false"}>
        <div className="lnw-fold-inner" inert={!open ? true : undefined}>{panel}</div>
      </div>
    </div>
    {calcPopover}
    {discardConfirmDialog}
    {removeRowConfirmDialog}
    </>
  );
}