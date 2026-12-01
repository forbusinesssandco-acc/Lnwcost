"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LucideGlyph, UiIcons } from "@/components/icons";
import {
  Button,
  EditableGroupNameInput,
  editableGroupNameFieldClass,
  IconActionButton,
  SectionHead,
  TextInput,
  focusRing,
} from "@/components/ui";
import { QuickCompareDialogShell } from "@/components/quick-compare-dialog-shell";
import {
  QC_GRID,
  QuickCompareLineBadge,
  QuickCompareReadout,
  qcColHead,
  qcUnitReadout,
} from "@/components/quick-compare-readout";
import {
  analyzeQuickCompare,
  buildQuickCompareShareText,
  formatQuickCompareAmount,
  formatQuickCompareFieldInput,
  type QuickCompareRowInput,
} from "@/lib/quick-compare";
import { formatBaht, formatQtyAmount, formatQtyFieldInput } from "@/utils/format";
import {
  QUICK_COMPARE_OPEN_KEY,
  defaultQuickCompareRows,
  loadStoredQuickCompareSession,
  saveQuickCompareSession,
  type QuickCompareSession,
} from "@/components/quick-price-compare-session";

export {
  QuickCompareOpenIcon,
  defaultQuickCompareRows,
  resetQuickCompareVatToggleInSession,
  saveQuickCompareSession,
  useQuickCompareOpenState,
} from "@/components/quick-price-compare-session";

const QC_FIELD_ORDER = ["name", "price", "qty"] as const;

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

const qcNumField = "num min-h-10 text-right text-sm";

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
  const [rows, setRows] = useState<QuickCompareRowInput[]>(defaultQuickCompareRows);
  const [groupName, setGroupName] = useState("");
  const [groupNameDraft, setGroupNameDraft] = useState("");
  const [groupNameEditing, setGroupNameEditing] = useState(false);
  const [addVatOnPromote, setAddVatOnPromote] = useState(false);
  const [openInternal, setOpenInternal] = useState(false);
  const [ready, setReady] = useState(false);
  const [copyPhase, setCopyPhase] = useState<CopyVisualPhase>("idle");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmRemoveRowId, setConfirmRemoveRowId] = useState<string | null>(null);
  const copyTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const skipPromoteRef = useRef(false);
  const rowsRef = useRef(rows);
  const groupNameRef = useRef(groupName);
  const addVatOnPromoteRef = useRef(addVatOnPromote);
  rowsRef.current = rows;
  groupNameRef.current = groupName;
  addVatOnPromoteRef.current = addVatOnPromote;

  const open = openProp ?? openInternal;
  const applyStoredSession = useCallback(() => {
    const parsed = loadStoredQuickCompareSession();
    if (parsed) {
      setRows(parsed.rows);
      setGroupName(parsed.groupName);
      setGroupNameDraft(parsed.groupName);
      setAddVatOnPromote(parsed.addVatOnPromote === true);
    }
  }, []);

  useEffect(() => {
    applyStoredSession();
    if (openProp === undefined) setOpenInternal(sessionStorage.getItem(QUICK_COMPARE_OPEN_KEY) === "1");
    setReady(true);
  }, [applyStoredSession, openProp]);

  useEffect(() => {
    if (!open || !ready) return;
    applyStoredSession();
  }, [open, ready, applyStoredSession]);

  useEffect(() => {
    if (!ready) return;
    saveQuickCompareSession({ rows, groupName });
  }, [groupName, rows, ready]);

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
      saveQuickCompareSession({ rows: fresh, groupName: "", addVatOnPromote: false });
    });
  }, [anchored, onPromoteRows]);

  const setExpanded = useCallback(
    (next: boolean) => {
      const wasOpen = openProp ?? openInternal;
      if (!next && wasOpen) promoteCurrentRows();
      if (!next) skipPromoteRef.current = false;
      if (openProp === undefined) setOpenInternal(next);
      onOpenChange?.(next);
      sessionStorage.setItem(QUICK_COMPARE_OPEN_KEY, next ? "1" : "0");
    },
    [onOpenChange, openInternal, openProp, promoteCurrentRows],
  );

  useEffect(() => {
    if (!closeRef) return;
    closeRef.current = () => setExpanded(false);
  }, [closeRef, setExpanded]);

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
    const fresh = defaultQuickCompareRows();
    setRows(fresh);
    setGroupName("");
    setGroupNameDraft("");
    saveQuickCompareSession({ rows: fresh, groupName: "", addVatOnPromote: false });
  }, []);

  function commitGroupName() {
    const trimmed = groupNameDraft.trim();
    setGroupNameDraft(trimmed);
    setGroupName(trimmed);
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

  const qcIconBtn =
    "glass-btn glass-btn-quiet flex size-9 shrink-0 items-center justify-center rounded-xl touch-manipulation disabled:opacity-40";
  const qcCopyBtn = `${qcIconBtn} rounded-lg`;

  if (anchored && !open) return null;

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
        const multiCompare = outcome.lines.length >= 2;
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
                className="min-h-10 text-sm sm:col-start-1"
              />
              <TextInput
                id={`qc-${row.id}-price`}
                aria-labelledby="qc-h-price"
                onKeyDown={(event) => {
                  if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
                  if (focusQuickCompareNeighbor(event.currentTarget, event.key)) event.preventDefault();
                }}
                value={row.totalPrice}
                onChange={(event) =>
                  updateRow(row.id, { totalPrice: formatQuickCompareFieldInput(event.target.value) })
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
                onKeyDown={(event) => {
                  if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
                  if (focusQuickCompareNeighbor(event.currentTarget, event.key)) event.preventDefault();
                }}
                value={row.quantity}
                onChange={(event) =>
                  updateRow(row.id, { quantity: formatQtyFieldInput(event.target.value) })
                }
                placeholder="0"
                inputMode="decimal"
                autoComplete="off"
                aria-label="จำนวน"
                className={`${qcNumField} sm:col-start-3`}
                onBlur={(event) => updateRow(row.id, { quantity: formatQtyAmount(event.target.value) })}
              />
              <QuickCompareReadout
                shellClass={qcUnitReadout}
                className="sm:col-start-4"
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
                className="sm:col-start-5"
                aria-live="polite"
                aria-readonly="true"
                tabIndex={-1}
              >
                <QuickCompareLineBadge line={line} multi={multiCompare} />
              </QuickCompareReadout>
              <div className="flex w-full shrink-0 items-center justify-end gap-1 sm:col-start-6 sm:w-auto sm:justify-center sm:self-center">
                <button
                  type="button"
                  className={`${qcIconBtn} ${focusRing}`}
                  aria-label={`ล้างข้อมูลแถว ${row.name || optionLetter(index + 1)}`}
                  onClick={() => clearRow(row.id)}
                >
                  <LucideGlyph icon={UiIcons.eraser} size={17} />
                </button>
                <button
                  type="button"
                  className={`${qcIconBtn} ${focusRing}`}
                  aria-label={`ลบแถว ${row.name || optionLetter(index + 1)}`}
                  disabled={rows.length <= 1}
                  onClick={() => setConfirmRemoveRowId(row.id)}
                >
                  <LucideGlyph icon={UiIcons.trash} size={17} />
                </button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );

  const addRowFooter = (
    <Button type="button" variant="quiet" className="min-h-9 px-3 text-sm w-full sm:w-auto" onClick={addRow}>
      <span className="inline-flex items-center gap-1.5">
        <LucideGlyph icon={UiIcons.plus} size={16} />
        เพิ่มตัวเลือก
      </span>
    </Button>
  );

  const panel = open ? (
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
                  onChange={(event) => setGroupNameDraft(event.target.value)}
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
                  title="ตั้งชื่อกลุ่ม"
                  aria-label="ชื่อกลุ่มเทียบเร็ว"
                  className={editableGroupNameFieldClass(groupNameEditing)}
                />
                <button
                  type="button"
                  aria-pressed={addVatOnPromote}
                  aria-label="ราคาบวก Vat 7%"
                  title="กรอกราคายังไม่รวม VAT — หน้าหลักจะแสดงยอดบวก VAT 7%"
                  className={`spring min-h-9 shrink-0 touch-manipulation rounded-xl px-2.5 text-xs ${
                    addVatOnPromote
                      ? "glass-chip tone-surface tone-surface--positive text-emerald"
                      : `glass-chip tone-surface tone-surface--neutral text-muted ${focusRing}`
                  }`}
                  onClick={() => setAddVatOnPromote((current) => !current)}
                >
                  ราคาบวก Vat
                </button>
              </div>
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
                  aria-label="ลบและไม่บันทึก"
                  className={`${qcIconBtn} ${focusRing}`}
                  onClick={() => setConfirmDiscard(true)}
                >
                  <LucideGlyph icon={UiIcons.trash} size={17} />
                </button>
                <button
                  type="button"
                  aria-label="หุบ กลับหน้าหลัก"
                  className={`${qcIconBtn} ${focusRing}`}
                  onClick={() => setExpanded(false)}
                >
                  <LucideGlyph icon={UiIcons.minus} size={17} />
                </button>
              </div>
          </div>
        }
        footer={addRowFooter}
      >
        {compareTable}
      </QuickCompareDialogShell>
    ) : (
      <div className="quick-compare-panel w-full min-w-0 max-w-full space-y-4">
        {compareTable}
        {addRowFooter}
      </div>
    )
  ) : null;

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

  if (anchored) {
    return (
      <>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">{panel}</div>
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
    {discardConfirmDialog}
    {removeRowConfirmDialog}
    </>
  );
}