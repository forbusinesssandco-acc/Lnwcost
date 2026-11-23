"use client";

import { Check, ChevronDown, Copy, Eraser, Minus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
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
import {
  analyzeQuickCompare,
  buildQuickCompareShareText,
  formatQuickCompareAmount,
  formatQuickCompareFieldInput,
  type QuickCompareLine,
  type QuickCompareRowInput,
} from "@/lib/quick-compare";
import { formatBaht } from "@/utils/format";

const STORAGE_KEY = "lnwcost:quick-compare:v2";
const STORAGE_KEY_LEGACY = "lnwcost:quick-compare:v1";
const OPEN_KEY = "lnwcost:quick-compare:open";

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

type QuickCompareSession = {
  rows: QuickCompareRowInput[];
  groupName: string;
  addVatOnPromote?: boolean;
};

function parseRowsPayload(data: unknown): QuickCompareRowInput[] | null {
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
}

function parseStoredSession(raw: string): QuickCompareSession | null {
  try {
    const data = JSON.parse(raw) as unknown;
    if (Array.isArray(data)) {
      const rows = parseRowsPayload(data);
      return rows ? { rows, groupName: "", addVatOnPromote: false } : null;
    }
    if (data && typeof data === "object") {
      const record = data as { rows?: unknown; groupName?: unknown; addVatOnPromote?: unknown };
      const rows = parseRowsPayload(record.rows);
      if (!rows) return null;
      const groupName = typeof record.groupName === "string" ? record.groupName : "";
      const addVatOnPromote = record.addVatOnPromote === true;
      return { rows, groupName, addVatOnPromote };
    }
  } catch {
    return null;
  }
  return null;
}

export function saveQuickCompareSession(session: QuickCompareSession) {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

/** เปิดเทียบเร็วใหม่จากไอคอน — VAT ปิดจนกว่าผู้ใช้จะกดเอง */
export function resetQuickCompareVatToggleInSession() {
  const parsed = loadStoredSession();
  if (!parsed) return;
  saveQuickCompareSession({ ...parsed, addVatOnPromote: false });
}

function saveStoredSession(session: QuickCompareSession) {
  saveQuickCompareSession(session);
}

export function defaultQuickCompareRows(): QuickCompareRowInput[] {
  return defaultRows();
}

const qcReadoutShell =
  "glass-chip qc-readout-field flex min-h-10 w-full max-w-full items-center rounded-2xl px-3 text-sm text-ink";

const qcReadout = `${qcReadoutShell} num justify-end text-right`;

const qcCompareReadout =
  "glass-chip qc-readout-field qc-compare-readout flex min-h-14 w-full max-w-full items-center justify-center rounded-2xl px-3 py-1.5 text-center text-sm leading-snug";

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

function compareSurfaceClass(line: QuickCompareLine | undefined, multi: boolean): string {
  if (!line || !multi || !line.compareTone) return "";
  const map = { best: "tone-surface--positive", tie: "tone-surface--warn", above: "tone-surface--danger" } as const;
  return `tone-surface ${map[line.compareTone]}`;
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

function loadStoredSession(): QuickCompareSession | null {
  const current = sessionStorage.getItem(STORAGE_KEY);
  if (current) {
    const parsed = parseStoredSession(current);
    if (parsed) return parsed;
  }
  const legacy = sessionStorage.getItem(STORAGE_KEY_LEGACY);
  if (!legacy) return null;
  const parsed = parseStoredSession(legacy);
  if (!parsed) return null;
  sessionStorage.removeItem(STORAGE_KEY_LEGACY);
  return parsed;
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

export function QuickPriceCompare({
  anchored = false,
  open: openProp,
  onOpenChange,
  onPromoteRows,
  closeRef,
}: QuickPriceCompareProps = {}) {
  const [rows, setRows] = useState<QuickCompareRowInput[]>(defaultRows);
  const [groupName, setGroupName] = useState("");
  const [groupNameDraft, setGroupNameDraft] = useState("");
  const [groupNameEditing, setGroupNameEditing] = useState(false);
  const [addVatOnPromote, setAddVatOnPromote] = useState(false);
  const [openInternal, setOpenInternal] = useState(false);
  const [ready, setReady] = useState(false);
  const [copyPhase, setCopyPhase] = useState<CopyVisualPhase>("idle");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const discardConfirmTitleId = useId();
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
    const parsed = loadStoredSession();
    if (parsed) {
      setRows(parsed.rows);
      setGroupName(parsed.groupName);
      setGroupNameDraft(parsed.groupName);
      setAddVatOnPromote(parsed.addVatOnPromote === true);
    }
  }, []);

  useEffect(() => {
    applyStoredSession();
    if (openProp === undefined) setOpenInternal(sessionStorage.getItem(OPEN_KEY) === "1");
    setReady(true);
  }, [applyStoredSession, openProp]);

  useEffect(() => {
    if (!open || !ready) return;
    applyStoredSession();
  }, [open, ready, applyStoredSession]);

  useEffect(() => {
    if (!ready) return;
    saveStoredSession({ rows, groupName });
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
      const fresh = defaultRows();
      setRows(fresh);
      setGroupName("");
      setGroupNameDraft("");
      setAddVatOnPromote(false);
      saveStoredSession({ rows: fresh, groupName: "", addVatOnPromote: false });
    });
  }, [anchored, onPromoteRows]);

  const setExpanded = useCallback(
    (next: boolean) => {
      const wasOpen = openProp ?? openInternal;
      if (!next && wasOpen) promoteCurrentRows();
      if (!next) skipPromoteRef.current = false;
      if (openProp === undefined) setOpenInternal(next);
      onOpenChange?.(next);
      sessionStorage.setItem(OPEN_KEY, next ? "1" : "0");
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
    const fresh = defaultRows();
    setRows(fresh);
    setGroupName("");
    setGroupNameDraft("");
    saveStoredSession({ rows: fresh, groupName: "", addVatOnPromote: false });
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
            <div className="flex items-center justify-between gap-2">
              <div className="relative z-10 flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1.5">
                <span className="inline-flex shrink-0 text-ink" aria-hidden>
                  <LucideGlyph icon={UiIcons.chart} size={22} />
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
                  <LucideGlyph icon={Trash2} size={17} />
                </button>
                <button
                  type="button"
                  aria-label="หุบ กลับหน้าหลัก"
                  className={`${qcIconBtn} ${focusRing}`}
                  onClick={() => setExpanded(false)}
                >
                  <LucideGlyph icon={Minus} size={17} />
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
                        updateRow(row.id, { quantity: formatQuickCompareFieldInput(event.target.value) })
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
                        className={`${qcCompareReadout} ${compareSurfaceClass(line, multiCompare)} ${compareToneClass(line, multiCompare)} sm:col-start-5`}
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

  const discardConfirmDialog = (
    <DismissibleOverlay
      open={confirmDiscard}
      onDismiss={() => setConfirmDiscard(false)}
      contentClassName="w-fit max-w-[calc(100%-0.5rem)]"
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={discardConfirmTitleId}
        className="glass-card flex w-fit flex-col items-center gap-3 rounded-3xl p-4 text-center sm:gap-4 sm:p-5"
      >
        <h2 id={discardConfirmTitleId} className="w-full text-base whitespace-nowrap">
          ลบข้อมูลเทียบเร็ว?
        </h2>
        <div className="flex w-full items-center justify-center gap-2">
          <Button type="button" variant="quiet" className="min-h-11" onClick={() => setConfirmDiscard(false)}>
            ยกเลิก
          </Button>
          <Button
            type="button"
            variant="danger"
            className="min-h-11"
            onClick={() => {
              setConfirmDiscard(false);
              discardSession();
            }}
          >
            ลบ
          </Button>
        </div>
      </div>
    </DismissibleOverlay>
  );

  if (anchored) {
    return (
      <>
        <div className="space-y-3">{panel}</div>
        {discardConfirmDialog}
      </>
    );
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
      iconClassName="text-olive"
      emphasis={open}
      className="home-bento-action-btn"
      aria-expanded={open}
      aria-controls="home-quick-compare"
      onClick={() => onOpenChange(!open)}
    />
  );
}