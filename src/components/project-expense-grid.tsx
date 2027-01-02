"use client";

import { Fragment, forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PROJECT_COST_HEADERS } from "@/constants/projects";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DeleteTrashGlyph, LucideGlyph, UiIcons } from "@/components/icons";
import { SheetSuggest } from "@/components/sheet-suggest";
import { GlassHint, GlassHintTruncated } from "@/components/glass-hint";
import { ProjectCalcFormulaHint } from "@/components/project-calc-formula-hint";
import { Button, GlassHintIconButton, TextInput, ThaiDateInput, focusRing } from "@/components/ui";
import { formatQtyAmount, formatQtyFieldInput, parseQtyNumber } from "@/utils/format";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { useSheetCatalog } from "@/hooks/use-sheet-catalog";
import { invalidateSpreadsheetClientCache } from "@/lib/sheets/client-fetch-cache";
import type { PoCatalogItem, PoCatalogSupplier } from "@/lib/sheets/google";
import { catalogItemPickerGroups } from "@/lib/po/po-launch-line";
import { formatDisplayDate } from "@/lib/dates";
import { formatThaiPhone } from "@/lib/format/thai-phone";
import { formatPartyTaxIdDisplay } from "@/lib/parties/format-identifiers";
import {
  markupIncrementHint,
  markupPctFromRowValues,
  markupTotalHint,
  rowCalcHint,
} from "@/lib/projects/expense-calc-hints";
import {
  displayProjectMoney,
  previewManualProjectCostRow,
  summarizeProjectExpenseRows,
  type ProjectExpenseTotals,
} from "@/lib/projects/expense-rows";
import { formatQuickCompareFieldInput, sanitizeDecimalFieldInput } from "@/lib/quick-compare";
import {
  applyCatalogItemPick,
  applyItemNameInput,
  buildDraftSnapshot,
  clearProjectExpenseDraft,
  expenseRowSignature,
  readSavedExpenseBatch,
  savedBatchMatches,
  writeSavedExpenseBatch,
  type ProjectExpenseSavedBatchRow,
  isProjectExpenseDraftComplete,
  isProjectExpenseDraftStarted,
  readProjectExpenseDraft,
  writeProjectExpenseDraft,
  type ProjectExpenseAutosaveStatus,
  type ProjectExpenseDraftEntry,
} from "@/lib/projects/expense-draft-store";

const COL = {
  lineNo: 0,
  name: 1,
  quantity: 2,
  unitEx: 3,
  vatUnit: 4,
  vatLine: 5,
  subtotal: 6,
  discount: 7,
  paid: 8,
  withMarkup: 9,
  markupOnly: 10,
  purchaseDate: 11,
  supplier: 12,
  note: 13,
  markupPct: 14,
} as const;

const CALC_INDICES_BEFORE_MARKUP = [COL.vatUnit, COL.vatLine, COL.subtotal, COL.paid] as const;
const MARKUP_INCREMENT_LABEL = PROJECT_COST_HEADERS[COL.markupOnly];

const entryInput =
  "project-expense-entry !m-0 !w-full !rounded-xl !border !border-[var(--line)] !bg-[var(--glass-fill-subtle)] shadow-none hover:!border-[var(--line)] focus:!border-[var(--line)] focus-visible:!border-[var(--line)] focus:!ring-1 focus:!ring-emerald/25";

const entryDateInput = `${entryInput} num !text-center !w-full !max-w-full`;

const suggestEntryInput = `${entryInput} glass-combobox-field !text-left !truncate`;

const markupPctShell = `glass-chip flex w-full items-center justify-center gap-1 ${entryInput} focus-within:!ring-1 focus-within:!ring-emerald/25`;

const ITEM_FIELD_BOX =
  "w-full min-w-0 max-w-full md:min-w-[16rem] md:w-[24rem] md:max-w-[32rem] md:shrink-0";

/** ความสูงหัวช่องร่วมกัน — แถวค่าอยู่แนวเดียวกับช่องกรอก */
const FIELD_LABEL_SLOT = "mb-0.5 flex min-h-5 items-end";

type EntryFieldSpec = {
  col: number;
  label: () => string;
  /** ความกว้างตามจำนวนหลักที่คาดหวัง */
  boxClass: string;
  decimal?: boolean;
  date?: boolean;
  labelLeft?: boolean;
  row: 1 | 2;
  suggest?: "item" | "supplier";
};

const ENTRY_ROW1_FIELDS: EntryFieldSpec[] = [
  {
    col: COL.name,
    label: () => PROJECT_COST_HEADERS[COL.name]!,
    boxClass: ITEM_FIELD_BOX,
    labelLeft: true,
    suggest: "item",
    row: 1,
  },
  { col: COL.quantity, label: () => PROJECT_COST_HEADERS[COL.quantity]!, boxClass: "w-[5.75rem] shrink-0", decimal: true, row: 1 },
  { col: COL.unitEx, label: () => PROJECT_COST_HEADERS[COL.unitEx]!, boxClass: "w-[7rem] shrink-0", decimal: true, row: 1 },
  { col: COL.discount, label: () => PROJECT_COST_HEADERS[COL.discount]!, boxClass: "w-[6.25rem] shrink-0", decimal: true, row: 1 },
  {
    col: COL.supplier,
    label: () => PROJECT_COST_HEADERS[COL.supplier]!,
    boxClass: "w-full min-w-0 max-w-full md:min-w-[11rem] md:w-[18rem] md:max-w-[24rem] md:shrink-0",
    labelLeft: true,
    suggest: "supplier",
    row: 1,
  },
];

const NOTE_FIELD: EntryFieldSpec = {
  col: COL.note,
  label: () => PROJECT_COST_HEADERS[COL.note]!,
  boxClass: ITEM_FIELD_BOX,
  labelLeft: true,
  row: 2,
};

const PURCHASE_DATE_FIELD: EntryFieldSpec = {
  col: COL.purchaseDate,
  label: () => PROJECT_COST_HEADERS[COL.purchaseDate]!,
  boxClass: "w-[7.5rem] shrink-0",
  date: true,
  row: 1,
};

export interface ProjectExpenseRow {
  sheetRow: number;
  values: string[];
}

export type ProjectExpenseSheetSyncState = {
  pendingComplete: number;
  hasIncompleteStarted: boolean;
  sheetSaved: boolean;
  /** มีชุดที่บันทึกล่าสุดให้ยกเลิก (จำข้ามการโหลดหน้า) */
  canUnsync: boolean;
};

export type ProjectExpenseSyncResult = {
  ok: number;
  failed: number;
  empty?: boolean;
  error?: string;
};

export type ProjectExpenseUnsyncResult = {
  removed: number;
  error?: string;
};

export type ProjectExpenseGridHandle = {
  syncToSheet: (onProgress?: (percent: number) => void) => Promise<ProjectExpenseSyncResult>;
  unsyncLastBatch: (onProgress?: (percent: number) => void) => Promise<ProjectExpenseUnsyncResult>;
};

type DraftState = ProjectExpenseDraftEntry;

const emptyDraft = (): DraftState => ({
  name: "",
  quantity: "1",
  unitExVat: "",
  discount: "",
  purchaseDate: "",
  supplier: "",
  note: "",
});

type DraftSlot = {
  verifyBeforeRetry?: boolean;
  id: string;
  draft: DraftState;
  markupPct: number;
};

function expenseSnapshot(slots: DraftSlot[]) {
  return buildDraftSnapshot(slots.map(({ draft, markupPct, verifyBeforeRetry }) => ({ draft, markupPct, verifyBeforeRetry })));
}

let draftSlotSeq = 0;
function newDraftSlot(markupPct: number): DraftSlot {
  draftSlotSeq += 1;
  return { id: `draft-${draftSlotSeq}`, draft: emptyDraft(), markupPct };
}

function previewForDraft(draft: DraftState, markupPct: number): string[] | null {
  if (!isProjectExpenseDraftComplete(draft)) return null;
  return previewManualProjectCostRow({
    name: draft.name.trim() || "—",
    quantity: draft.quantity,
    unitExVat: draft.unitExVat,
    discount: draft.discount,
    purchaseDate: draft.purchaseDate,
    supplier: draft.supplier,
    note: draft.note,
    markupPct,
  });
}

function draftHasContent(draft: DraftState): boolean {
  return (
    isProjectExpenseDraftStarted(draft) || Boolean(draft.note.trim() || draft.discount.trim())
  );
}

function draftField(col: number, draft: DraftState): string {
  if (col === COL.name) return draft.name;
  if (col === COL.quantity) return draft.quantity;
  if (col === COL.unitEx) return draft.unitExVat;
  if (col === COL.discount) return draft.discount;
  if (col === COL.purchaseDate) return draft.purchaseDate;
  if (col === COL.supplier) return draft.supplier;
  if (col === COL.note) return draft.note;
  return "";
}

function patchDraft(col: number, value: string): Partial<DraftState> {
  if (col === COL.name) return { name: value };
  if (col === COL.quantity) return { quantity: value };
  if (col === COL.unitEx) return { unitExVat: value };
  if (col === COL.discount) return { discount: value };
  if (col === COL.purchaseDate) return { purchaseDate: value };
  if (col === COL.supplier) return { supplier: value };
  if (col === COL.note) return { note: value };
  return {};
}

export const ProjectExpenseGrid = forwardRef<
  ProjectExpenseGridHandle,
  {
    title: string;
    spreadsheetId: string;
    markupPct: number;
    expenses: ProjectExpenseRow[];
    disabled?: boolean;
    onChange: (project: { expenses: ProjectExpenseRow[]; expenseRowCount: number }) => void;
    onTotalsChange?: (totals: ProjectExpenseTotals) => void;
    onAutosaveStatus?: (status: ProjectExpenseAutosaveStatus) => void;
    onSheetSyncState?: (state: ProjectExpenseSheetSyncState) => void;
  }
>(function ProjectExpenseGrid(
  {
    title,
    spreadsheetId,
    markupPct,
    expenses,
    disabled,
    onChange,
    onTotalsChange,
    onAutosaveStatus,
    onSheetSyncState,
  },
  ref,
) {
  const headers = useMemo(() => [...PROJECT_COST_HEADERS], []);
  const { signedIn, accountId } = useGoogleSheets();
  const { suppliers, items } = useSheetCatalog(signedIn, spreadsheetId);
  const supplierOptions = useMemo(
    () => [...suppliers].sort((left, right) => left.name.localeCompare(right.name, "th")),
    [suppliers],
  );

  // แถวว่างตั้งต้นเฉพาะโปรเจกต์ที่ยังไม่มีรายการ — มีรายการแล้วให้ผู้ใช้กด «เพิ่มรายการ» เอง
  const [draftSlots, setDraftSlots] = useState<DraftSlot[]>(() =>
    expenses.length > 0 ? [] : [newDraftSlot(markupPct)],
  );
  const [savedBatch, setSavedBatchState] = useState<ProjectExpenseSavedBatchRow[]>(() =>
    readSavedExpenseBatch(accountId, spreadsheetId, title, expenses),
  );
  function setSavedBatch(batch: ProjectExpenseSavedBatchRow[]) {
    setSavedBatchState(batch);
    writeSavedExpenseBatch(accountId, spreadsheetId, title, batch);
  }
  const writing = useRef(false);
  const [retrySlot, setRetrySlot] = useState<DraftSlot | null>(null);
  const autosaveReadyRef = useRef(false);
  const lastPersistedDraftRef = useRef<string | null>(null);
  const expensesRef = useRef(expenses);
  useLayoutEffect(() => {
    expensesRef.current = expenses;
  }, [expenses]);

  useEffect(() => {
    if (!spreadsheetId || !title) return;
    autosaveReadyRef.current = false;
    const snapshot = readProjectExpenseDraft(accountId, spreadsheetId, title);
    queueMicrotask(() => {
      if (snapshot?.slots.length) {
        lastPersistedDraftRef.current = JSON.stringify(snapshot);
        setDraftSlots(
          snapshot.slots.map((entry) => {
            const slot = newDraftSlot(entry.markupPct);
            return { ...slot, ...entry, draft: { ...entry.draft } };
          }),
        );
      } else {
        lastPersistedDraftRef.current = null;
        setDraftSlots(expensesRef.current.length > 0 ? [] : [newDraftSlot(markupPct)]);
      }
    });
    const readyTimer = window.setTimeout(() => {
      autosaveReadyRef.current = true;
    }, 500);
    return () => window.clearTimeout(readyTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload draft on sheet/project key only
  }, [accountId, spreadsheetId, title]);

  useEffect(() => {
    queueMicrotask(() => { setDraftSlots((slots) => slots.map((slot) => ({ ...slot, markupPct }))); });
  }, [markupPct]);

  useEffect(() => {
    if (disabled || !autosaveReadyRef.current || !onAutosaveStatus) return;
    const handle = window.setTimeout(() => {
      const hasIncompleteStarted = draftSlots.some(
        (slot) => isProjectExpenseDraftStarted(slot.draft) && !isProjectExpenseDraftComplete(slot.draft),
      );
      const completeSlots = draftSlots.filter((slot) => isProjectExpenseDraftComplete(slot.draft));
      if (hasIncompleteStarted) return;
      if (completeSlots.length === 0) {
        if (lastPersistedDraftRef.current !== null) {
          clearProjectExpenseDraft(accountId, spreadsheetId, title);
          lastPersistedDraftRef.current = null;
        }
        return;
      }
      const snapshot = expenseSnapshot(completeSlots);
      const serialized = JSON.stringify(snapshot);
      if (serialized === lastPersistedDraftRef.current) return;
      const error = writeProjectExpenseDraft(accountId, spreadsheetId, title, snapshot);
      const at = Date.now();
      if (error) onAutosaveStatus({ kind: "error", message: error, at });
      else lastPersistedDraftRef.current = serialized;
    }, 450);
    return () => window.clearTimeout(handle);
  }, [accountId, disabled, draftSlots, onAutosaveStatus, spreadsheetId, title]);
  const [deleteRow, setDeleteRow] = useState<ProjectExpenseRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteRowError, setDeleteRowError] = useState<string | null>(null);
  const [discardDraftId, setDiscardDraftId] = useState<string | null>(null);

  const draftPreviewRows = useMemo(
    () =>
      draftSlots.flatMap((slot) => {
        const preview = previewForDraft(slot.draft, slot.markupPct);
        return preview?.[COL.name]?.trim() ? [preview] : [];
      }),
    [draftSlots],
  );

  useEffect(() => {
    if (!onTotalsChange) return;
    const rows = expenses.map((row) => row.values);
    rows.push(...draftPreviewRows);
    onTotalsChange(summarizeProjectExpenseRows(rows, { fallbackMarkupPct: markupPct }));
  }, [draftPreviewRows, expenses, markupPct, onTotalsChange]);

  const pendingComplete = useMemo(
    () => draftSlots.filter((slot) => isProjectExpenseDraftComplete(slot.draft)).length,
    [draftSlots],
  );
  const hasIncompleteStarted = useMemo(
    () =>
      draftSlots.some(
        (slot) => isProjectExpenseDraftStarted(slot.draft) && !isProjectExpenseDraftComplete(slot.draft),
      ),
    [draftSlots],
  );
  const sheetSaved =
    pendingComplete === 0 && !hasIncompleteStarted && savedBatch.length > 0;
  const canUnsync = savedBatch.length > 0;

  useEffect(() => {
    onSheetSyncState?.({ pendingComplete, hasIncompleteStarted, sheetSaved, canUnsync });
  }, [canUnsync, hasIncompleteStarted, onSheetSyncState, pendingComplete, sheetSaved]);

  function setDraftSlotMarkup(id: string, markupPctValue: number) {
    setDraftSlots((slots) =>
      slots.map((slot) => (slot.id === id ? { ...slot, markupPct: markupPctValue } : slot)),
    );
  }

  function deletePayload(row: ProjectExpenseRow) {
    return { spreadsheetId, title, sheetRow: row.sheetRow, expectName: row.values[1], expectedValues: row.values };
  }

  async function ensureProjectOnSheet(): Promise<string | null> {
    const probe = await fetch(
      `/api/sheets/projects/item?spreadsheetId=${encodeURIComponent(spreadsheetId)}&title=${encodeURIComponent(title)}`,
    );
    if (probe.ok) return null;
    if (probe.status !== 404) return "ตรวจสอบโปรเจกต์ในชีตไม่ได้ กรุณาลองอีกครั้ง";
    const createMarkup = markupPct;
    const create = await fetch("/api/sheets/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spreadsheetId, title, markupPct: createMarkup }),
    });
    const data = (await create.json().catch(() => ({}))) as { error?: string };
    if (create.ok) {
      invalidateSpreadsheetClientCache(spreadsheetId);
      return null;
    }
    if ((data.error ?? "").includes("มีโปรเจกต์นี้")) return null;
    return data.error ?? "สร้างแท็บโปรเจกต์ในชีตไม่สำเร็จ";
  }

  async function postDraftSlot(slot: DraftSlot, expectedCount: number) {
    const { draft, markupPct: rowMarkupPct } = slot;
    const response = await fetch("/api/sheets/projects/expense", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        spreadsheetId,
        title,
        expectedCount,
        name: draft.name,
        quantity: draft.quantity,
        unitExVat: draft.unitExVat,
        discount: draft.discount,
        purchaseDate: draft.purchaseDate,
        supplier: draft.supplier,
        note: draft.note,
        markupPct: rowMarkupPct,
      }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      error?: string;
      project?: { expenses: ProjectExpenseRow[]; expenseRowCount: number };
    };
    if (!response.ok || !Array.isArray(data?.project?.expenses)) {
      return { error: data?.error ?? "ยืนยันผลการบันทึกไม่ได้" };
    }
    invalidateSpreadsheetClientCache(spreadsheetId);
    return { project: data.project };
  }

  useImperativeHandle(
    ref,
    () => ({
      async syncToSheet(onProgress) {
        const pending = draftSlots.filter((slot) => isProjectExpenseDraftComplete(slot.draft));
        if (pending.length === 0) return { ok: 0, failed: 0, empty: true };
        if (hasIncompleteStarted) {
          return { ok: 0, failed: 0, error: "กรอกรายการที่ค้างให้ครบก่อนบันทึก" };
        }
        if (writing.current) return { ok: 0, failed: 0, error: "กำลังบันทึกค่าใช้จ่าย" };
        const uncertain = pending.find((slot) => slot.verifyBeforeRetry);
        if (uncertain) {
          setRetrySlot(uncertain);
          return { ok: 0, failed: 0, error: "" };
        }
        writing.current = true;
        try {
          onProgress?.(4);
          const ensureError = await ensureProjectOnSheet();
          if (ensureError) return { ok: 0, failed: 0, error: ensureError };
          const added: ProjectExpenseSavedBatchRow[] = [];
          let latest = expensesRef.current;
          let ok = 0;
          let error = "";
          for (const slot of pending) {
            // Persist the in-flight row before POST so a lost response or reload cannot replay it silently.
            const remaining = pending.slice(ok);
            const marked = { ...slot, verifyBeforeRetry: true };
            const snapshot = expenseSnapshot([marked, ...remaining.slice(1)]);
            const storageError = writeProjectExpenseDraft(accountId, spreadsheetId, title, snapshot);
            if (storageError) {
              error = storageError;
              break;
            }
            lastPersistedDraftRef.current = JSON.stringify(snapshot);
            const result = await postDraftSlot(slot, latest.length).catch(() => ({
              project: undefined, error: "ขาดการเชื่อมต่อ กรุณาตรวจสอบรายการในชีตก่อนบันทึกอีกครั้ง",
            }));
            if (!result.project) {
              invalidateSpreadsheetClientCache(spreadsheetId);
              setDraftSlots((slots) => slots.map((entry) => entry.id === slot.id ? marked : entry));
              error = result.error ?? "ยืนยันผลการบันทึกไม่ได้";
              break;
            }
            ok++;
            setDraftSlots((slots) => slots.filter((entry) => entry.id !== slot.id));
            const rest = remaining.slice(1);
            if (rest.length) {
              const next = expenseSnapshot(rest);
              error = writeProjectExpenseDraft(accountId, spreadsheetId, title, next) ?? "";
              if (!error) lastPersistedDraftRef.current = JSON.stringify(next);
            } else {
              clearProjectExpenseDraft(accountId, spreadsheetId, title);
              lastPersistedDraftRef.current = null;
            }
            const before = new Set(latest.map((row) => row.sheetRow));
            latest = result.project.expenses;
            onChange(result.project);
            onProgress?.(Math.round((ok / pending.length) * 100));
            const fresh = latest.filter((row) => !before.has(row.sheetRow));
            if (fresh.length !== 1) {
              setSavedBatch([]);
              error = "รายการในชีตเปลี่ยนระหว่างบันทึก กรุณาโหลดหน้าใหม่เพื่อตรวจสอบ";
              break;
            }
            added.push({ sheetRow: fresh[0].sheetRow, signature: expenseRowSignature(fresh[0].values) });
            setSavedBatch([...added]);
            if (error) break;
          }
          return { ok, failed: pending.length - ok, error: error || undefined };
        } finally {
          writing.current = false;
        }
      },
      async unsyncLastBatch(onProgress) {
        if (savedBatch.length === 0) return { removed: 0, error: "ยังไม่มีแถวที่บันทึกในชุดล่าสุด" };
        if (!savedBatchMatches(savedBatch, expensesRef.current)) {
          setSavedBatch([]);
          return { removed: 0, error: "รายการในชีตเปลี่ยนไปแล้ว ยกเลิกชุดนี้ไม่ได้ ลบทีละรายการแทน" };
        }
        const originalRows = expensesRef.current;
        const rows = savedBatch.map((row) => row.sheetRow).sort((left, right) => right - left);
        let removed = 0;
        let lastError = "";
        for (let index = 0; index < rows.length; index += 1) {
          const sheetRow = rows[index]!;
          const row = originalRows.find((entry) => entry.sheetRow === sheetRow);
          if (!row) return { removed, error: "ไม่พบแถวเดิม กรุณาโหลดหน้าใหม่" };
          const response = await fetch("/api/sheets/projects/expense", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(deletePayload(row)),
          });
          const data = (await response.json().catch(() => ({}))) as {
            error?: string;
            project?: { expenses: ProjectExpenseRow[]; expenseRowCount: number };
          };
          onProgress?.(Math.round(((index + 1) / rows.length) * 100));
          if (!response.ok || !data.project) {
            lastError = data.error ?? "ยกเลิกการบันทึกไม่สำเร็จ";
            break;
          }
          invalidateSpreadsheetClientCache(spreadsheetId);
          removed += 1;
          onChange({
            expenses: data.project.expenses,
            expenseRowCount: data.project.expenseRowCount,
          });
        }
        if (removed > 0) setSavedBatch([]);
        return { removed, error: lastError || undefined };
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ensureProjectOnSheet/postDraftSlot close over latest grid state
    [accountId, draftSlots, hasIncompleteStarted, markupPct, onChange, spreadsheetId, savedBatch, title],
  );

  function requestRemoveDraft(slotId: string) {
    const slot = draftSlots.find((entry) => entry.id === slotId);
    if (!slot) return;
    if (draftHasContent(slot.draft)) {
      setDiscardDraftId(slotId);
      return;
    }
    setDraftSlots((slots) => slots.filter((entry) => entry.id !== slotId));
  }

  function confirmDiscardDraft() {
    if (!discardDraftId) return;
    const id = discardDraftId;
    setDiscardDraftId(null);
    setDraftSlots((slots) => slots.filter((entry) => entry.id !== id));
  }

  async function removeRow() {
    if (deleteRow == null) return;
    setDeleting(true);
    try {
      const response = await fetch("/api/sheets/projects/expense", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(deletePayload(deleteRow)),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        project?: { expenses: ProjectExpenseRow[]; expenseRowCount: number };
      };
      if (!response.ok || !data.project) {
        setDeleteRow(null);
        setDeleteRowError(data.error ?? "ลบแถวไม่สำเร็จ ลองใหม่");
        return;
      }
      invalidateSpreadsheetClientCache(spreadsheetId);
      onChange(data.project);
      setSavedBatch([]); // เลขแถวเลื่อนแล้ว ชุดที่จำไว้ใช้ไม่ได้
      setDeleteRow(null);
    } catch {
      setDeleteRow(null);
      setDeleteRowError("ยืนยันการลบไม่ได้ กรุณาโหลดหน้าใหม่เพื่อตรวจสอบ");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-3">
      <ul className="flex flex-col gap-3">
        {expenses.map((row) => (
          <SavedExpenseCard
            key={row.sheetRow}
            headers={headers}
            values={row.values}
            onDelete={() => setDeleteRow(row)}
            deleteDisabled={disabled || deleting}
          />
        ))}
        {draftSlots.map((slot, index) => (
          <DraftExpenseCard
            key={slot.id}
            headers={headers}
            lineNo={expenses.length + index + 1}
            draft={slot.draft}
            setDraft={(updater) =>
              setDraftSlots((slots) =>
                slots.map((entry) => {
                  if (entry.id !== slot.id) return entry;
                  const nextDraft =
                    typeof updater === "function" ? updater(entry.draft) : updater;
                  return { ...entry, draft: nextDraft };
                }),
              )
            }
            preview={previewForDraft(slot.draft, slot.markupPct)}
            markupPct={slot.markupPct}
            onMarkupPctChange={(value) => setDraftSlotMarkup(slot.id, value)}
            disabled={disabled}
            supplierOptions={supplierOptions}
            catalogItems={items}
            itemGroups={catalogItemPickerGroups(items, slot.draft.supplier)}
            onRemove={() => requestRemoveDraft(slot.id)}
            removeDisabled={disabled}
          />
        ))}
      </ul>
      <div className="flex justify-start">
        <Button
          type="button"
          variant="quiet"
          className="min-h-11"
          disabled={disabled}
          onClick={() => setDraftSlots((slots) => [...slots, newDraftSlot(markupPct)])}
        >
          <LucideGlyph icon={UiIcons.plus} size={18} className="text-[var(--emerald-ink)]" aria-hidden />
          เพิ่มรายการ
        </Button>
      </div>
      <ConfirmDialog
        open={retrySlot != null}
        title="ตรวจสอบค่าใช้จ่ายในชีตแล้วหรือยัง?"
        description={`ยังยืนยันผลของ “${retrySlot?.draft.name ?? ""}” ไม่ได้ หากพบในชีตแล้ว ให้ยกเลิกและลบเฉพาะร่างในเครื่อง หากไม่พบ ให้ยืนยันแล้วกดบันทึกอีกครั้ง`}
        tone="neutral"
        confirmLabel="ตรวจแล้ว ไม่พบในชีต"
        onDismiss={() => setRetrySlot(null)}
        onConfirm={() => {
          setDraftSlots((slots) => slots.map((slot) => slot.id === retrySlot?.id ? { ...slot, verifyBeforeRetry: false } : slot));
          setRetrySlot(null);
        }}
      />
      <ConfirmDialog
        open={deleteRow != null}
        onDismiss={() => !deleting && setDeleteRow(null)}
        title="ลบแถวค่าใช้จ่าย?"
        description="ถอนแถวออกจากแท็บงานในชีต"
        confirmLabel={deleting ? "กำลังลบ…" : "ลบ"}
        pending={deleting}
        onConfirm={() => void removeRow()}
      />
      <ConfirmDialog
        open={deleteRowError != null}
        onDismiss={() => setDeleteRowError(null)}
        title="ลบแถวไม่สำเร็จ"
        description={deleteRowError ?? ""}
        confirmLabel="ตกลง"
        tone="notice"
        noticeKind="error"
      />
      <ConfirmDialog
        open={discardDraftId != null}
        onDismiss={() => setDiscardDraftId(null)}
        title="ลบรายการร่าง?"
        description="ถอนรายการที่ยังไม่บันทึกลงชีต"
        confirmLabel="ลบ"
        onConfirm={confirmDiscardDraft}
      />
    </div>
  );
});
ProjectExpenseGrid.displayName = "ProjectExpenseGrid";

function SavedExpenseCard({
  headers,
  values,
  onDelete,
  deleteDisabled,
}: {
  headers: string[];
  values: string[];
  onDelete: () => void;
  deleteDisabled?: boolean;
}) {
  const lineNo = values[COL.lineNo]?.trim() || "—";
  const name = values[COL.name]?.trim() || "—";
  const paidRaw = values[COL.paid]?.trim() ?? "";
  const paid = paidRaw ? displayProjectMoney(paidRaw) || paidRaw : "—";

  return (
    <li className="project-expense-card glass-card rounded-2xl border border-[var(--line)] p-2.5">
      <div className="mb-2 flex min-w-0 items-center gap-2">
        <LineBadge n={lineNo} />
        <GlassHint
          hint={name}
          showHint={name !== "—"}
          wrapperClassName="min-w-0 flex-1 overflow-visible"
        >
          <p className="min-w-0 w-full truncate text-sm text-ink">{name}</p>
        </GlassHint>
        <ProjectCalcFormulaHint
          formula={paid !== "—" ? rowCalcHint(COL.paid) : undefined}
          wrapperClassName="shrink-0"
        >
          <p className={`num text-sm tabular-nums text-ink${paid !== "—" ? " cursor-help" : ""}`}>
            {paid}
          </p>
        </ProjectCalcFormulaHint>
      </div>
      <EntryTier
        mode="read"
        headers={headers}
        calcValues={values}
        values={values}
        onRemove={onDelete}
        removeDisabled={deleteDisabled}
      />
    </li>
  );
}

function DraftExpenseCard({
  headers,
  lineNo,
  draft,
  setDraft,
  preview,
  markupPct,
  onMarkupPctChange,
  disabled,
  supplierOptions,
  catalogItems,
  itemGroups,
  onRemove,
  removeDisabled,
}: {
  headers: string[];
  lineNo: number;
  draft: DraftState;
  setDraft: React.Dispatch<React.SetStateAction<DraftState>>;
  preview: string[] | null;
  markupPct: number;
  onMarkupPctChange: (value: number) => void;
  disabled?: boolean;
  supplierOptions: PoCatalogSupplier[];
  catalogItems: PoCatalogItem[];
  itemGroups?: { label: string; options: PoCatalogItem[] }[];
  onRemove: () => void;
  removeDisabled?: boolean;
}) {
  return (
    <li className="project-expense-card glass-card rounded-2xl border border-dashed border-[var(--line)] bg-white/50 p-2.5">
      <EntryTier
        mode="edit"
        draft={draft}
        setDraft={setDraft}
        locked={disabled}
        lineNo={String(lineNo)}
        headers={headers}
        calcValues={preview ?? []}
        markupPct={markupPct}
        onMarkupPctChange={onMarkupPctChange}
        supplierOptions={supplierOptions}
        catalogItems={catalogItems}
        itemGroups={itemGroups}
        onRemove={onRemove}
        removeDisabled={removeDisabled || disabled}
      />
    </li>
  );
}

function EntryTier({
  mode,
  values,
  draft,
  setDraft,
  locked,
  lineNo,
  headers,
  calcValues,
  markupPct,
  onMarkupPctChange,
  supplierOptions,
  catalogItems,
  itemGroups,
  onCommit,
  onRemove,
  removeDisabled,
}: {
  mode: "read" | "edit";
  values?: string[];
  draft?: DraftState;
  setDraft?: React.Dispatch<React.SetStateAction<DraftState>>;
  locked?: boolean;
  lineNo?: string;
  headers: string[];
  calcValues: string[];
  markupPct?: number;
  onMarkupPctChange?: (value: number) => void;
  supplierOptions?: PoCatalogSupplier[];
  catalogItems?: PoCatalogItem[];
  itemGroups?: { label: string; options: PoCatalogItem[] }[];
  /** กด Enter ที่ช่องหมายเหตุเพื่อเพิ่มแถว */
  onCommit?: () => void;
  onRemove?: () => void;
  removeDisabled?: boolean;
}) {
  const lineNoIndent = lineNo ? "pl-[calc(1.75rem+0.5rem)]" : "";

  return (
    <div className="flex min-w-0 flex-col gap-y-1.5" aria-label="ข้อมูลกรอกและยอดคำนวณ">
      <div className="flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1.5">
        <EntryRow
          fields={ENTRY_ROW1_FIELDS}
          mode={mode}
          values={values}
          draft={draft}
          setDraft={setDraft}
          locked={locked}
          lineNo={lineNo}
          supplierOptions={supplierOptions}
          catalogItems={catalogItems}
          itemGroups={itemGroups}
        />
        <div className="flex shrink-0 items-start gap-0.5">
          <ProjectMarkupPctSlot
            mode={mode}
            label={headers[COL.markupPct] ?? PROJECT_COST_HEADERS[COL.markupPct]}
            markupPct={markupPct}
            calcValues={calcValues}
            disabled={locked}
            onMarkupPctChange={onMarkupPctChange}
          />
          {onRemove ? (
            <ExpenseRowRemoveButton onClick={onRemove} disabled={removeDisabled} />
          ) : null}
        </div>
      </div>
      <div className={`flex w-full min-w-0 flex-wrap items-start gap-x-1.5 gap-y-1.5 ${lineNoIndent}`}>
        <div className={`min-w-0 max-w-full ${NOTE_FIELD.boxClass}`}>
          <EntryFieldCell
            field={NOTE_FIELD}
            mode={mode}
            values={values}
            draft={draft}
            setDraft={setDraft}
            locked={locked}
            onCommit={onCommit}
          />
        </div>
        <div className={`min-w-0 max-w-full shrink-0 ${PURCHASE_DATE_FIELD.boxClass}`}>
          <EntryFieldCell
            field={PURCHASE_DATE_FIELD}
            mode={mode}
            values={values}
            draft={draft}
            setDraft={setDraft}
            locked={locked}
          />
        </div>
        <CalcRow headers={headers} values={calcValues} markupPct={markupPct} />
      </div>
    </div>
  );
}

function EntryFieldCell({
  field,
  mode,
  values,
  draft,
  setDraft,
  locked,
  supplierOptions,
  catalogItems,
  itemGroups,
  onCommit,
}: {
  field: EntryFieldSpec;
  mode: "read" | "edit";
  values?: string[];
  draft?: DraftState;
  setDraft?: React.Dispatch<React.SetStateAction<DraftState>>;
  locked?: boolean;
  supplierOptions?: PoCatalogSupplier[];
  catalogItems?: PoCatalogItem[];
  itemGroups?: { label: string; options: PoCatalogItem[] }[];
  onCommit?: () => void;
}) {
  const rawRead = mode === "read" ? (values?.[field.col]?.trim() ?? "") : "";
  const displayRead = field.date
    ? formatDisplayDate(rawRead, "/") || rawRead || "—"
    : field.decimal && rawRead
      ? field.col === COL.quantity
        ? rawRead
        : displayProjectMoney(rawRead) || "—"
      : rawRead || "—";
  const readHoverTitle =
    rawRead && displayRead !== "—" ? (field.decimal ? displayRead : rawRead) : undefined;

  return (
    <>
      <GlassHintTruncated
        text={field.label()}
        className={`${FIELD_LABEL_SLOT} w-full truncate text-xs text-muted ${
          field.labelLeft ? "justify-start text-left" : "justify-center text-center"
        }`}
        wrapperClassName="w-full"
      />
      {mode === "read" ? (
        <GlassHint
          hint={readHoverTitle ?? ""}
          showHint={Boolean(readHoverTitle)}
          wrapperClassName="block min-w-0 w-full overflow-visible"
        >
          <p
            className={`project-expense-readout min-h-[2.375rem] min-w-0 w-full rounded-xl bg-[var(--glass-fill-subtle)] px-2 py-1.5 text-[0.8125rem] leading-[1.7] text-ink ${
              field.date ? "num text-center tabular-nums" : field.decimal ? "num text-center tabular-nums" : "text-left"
            }`}
          >
            <span className="block truncate">{displayRead}</span>
          </p>
        </GlassHint>
      ) : field.date ? (
        <ThaiDateInput
          compact
          className="w-full max-w-full"
          inputClassName={entryDateInput}
          displaySeparator="/"
          value={draftField(field.col, draft!)}
          onChange={(value) => setDraft?.((p) => ({ ...p, ...patchDraft(field.col, value) }))}
          disabled={locked}
        />
      ) : field.suggest === "supplier" ? (
        <SheetSuggest
          comboboxCaret
          inputClassName={suggestEntryInput}
          value={draftField(field.col, draft!)}
          options={supplierOptions ?? []}
          disabled={locked}
          autoComplete="organization"
          inputName="vendor_organization"
          optionDetail={(party) =>
            [formatPartyTaxIdDisplay(party.taxId), party.phone ? formatThaiPhone(party.phone) : ""]
              .filter((part) => part.trim())
              .join(" · ")
          }
          onChange={(value) => setDraft?.((prev) => ({ ...prev, supplier: value }))}
          onPick={(party) => setDraft?.((prev) => ({ ...prev, supplier: party.name }))}
        />
      ) : field.suggest === "item" ? (
        <SheetSuggest
          comboboxCaret
          inputClassName={suggestEntryInput}
          value={draftField(field.col, draft!)}
          options={catalogItems ?? []}
          groups={itemGroups}
          disabled={locked}
          optionKey={(item) => `${item.supplierId}:${item.name}`}
          optionDetail={(item) =>
            [item.supplierName, item.unit, displayProjectMoney(item.unitPrice)]
              .filter((part) => part.trim())
              .join(" · ")
          }
          onChange={(value) => setDraft?.((prev) => applyItemNameInput(prev, value))}
          onPick={(item) =>
            setDraft?.((prev) =>
              applyCatalogItemPick(prev, { ...item, unitPrice: displayProjectMoney(item.unitPrice) }),
            )
          }
        />
      ) : field.col === COL.quantity ? (
        <ProjectExpenseQtyStepper
          value={draftField(field.col, draft!)}
          disabled={locked}
          onChange={(next) => setDraft?.((p) => ({ ...p, quantity: next }))}
        />
      ) : (
        <TextInput
          className={`${entryInput} ${field.decimal ? "num !text-center" : "!text-left"}`}
          value={draftField(field.col, draft!)}
          onChange={(e) => {
            const raw = e.target.value;
            const next = field.decimal ? formatQuickCompareFieldInput(raw) : raw;
            setDraft?.((p) => ({ ...p, ...patchDraft(field.col, next) }));
          }}
          onBlur={(e) => {
            if (!field.decimal) return;
            const formatted = displayProjectMoney(sanitizeDecimalFieldInput(e.target.value));
            if (formatted) setDraft?.((p) => ({ ...p, ...patchDraft(field.col, formatted) }));
          }}
          disabled={locked}
          inputMode={field.decimal ? "decimal" : "text"}
          maxLength={field.decimal ? 18 : undefined}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || field.col !== COL.note || !onCommit) return;
            event.preventDefault();
            onCommit();
          }}
        />
      )}
    </>
  );
}

function stepProjectQty(value: string, delta: number): string {
  const next = Math.max(0, parseQtyNumber(value) + delta);
  return formatQtyAmount(next);
}

function ProjectExpenseQtyStepper({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  const atMin = parseQtyNumber(value) <= 0;
  const step = (delta: number) => onChange(stepProjectQty(value, delta));

  const qtyBtnClass = `glass-btn glass-btn-quiet flex flex-1 items-center justify-center rounded-md bg-transparent touch-manipulation disabled:opacity-40 ${focusRing}`;

  return (
    <div className="relative w-full max-w-full">
      <input
        type="text"
        inputMode="decimal"
        aria-label={PROJECT_COST_HEADERS[COL.quantity]!}
        disabled={disabled}
        value={value}
        className={`glass-chip ${entryInput} num !text-center !pr-[1.75rem]`}
        onChange={(event) => onChange(formatQtyFieldInput(event.target.value))}
        onBlur={() => onChange(formatQtyAmount(value))}
      />
      <div
        className="pointer-events-none absolute inset-y-[0.45rem] right-[0.4rem] flex w-[1.25rem] flex-col justify-between"
        role="group"
        aria-label="ปรับจำนวนทีละหน่วย"
      >
        <GlassHint hint="เพิ่มจำนวน" wrapperClassName="pointer-events-auto">
          <button
            type="button"
            className={`${qtyBtnClass} min-h-0`}
            aria-label="เพิ่มจำนวนหนึ่งหน่วย"
            disabled={disabled}
            onClick={() => step(1)}
          >
            <span className="glass-btn-label inline-flex">
              <LucideGlyph icon={UiIcons.chevronUp} size={13} className="text-muted" />
            </span>
          </button>
        </GlassHint>
        <GlassHint hint="ลดจำนวน" wrapperClassName="pointer-events-auto">
          <button
            type="button"
            className={`${qtyBtnClass} min-h-0`}
            aria-label="ลดจำนวนหนึ่งหน่วย"
            disabled={disabled || atMin}
            onClick={() => step(-1)}
          >
            <span className="glass-btn-label inline-flex">
              <LucideGlyph icon={UiIcons.chevronDown} size={13} className="text-muted" />
            </span>
          </button>
        </GlassHint>
      </div>
    </div>
  );
}

function EntryRow({
  fields,
  mode,
  values,
  draft,
  setDraft,
  locked,
  lineNo,
  supplierOptions,
  catalogItems,
  itemGroups,
  onCommit,
}: {
  fields: EntryFieldSpec[];
  mode: "read" | "edit";
  values?: string[];
  draft?: DraftState;
  setDraft?: React.Dispatch<React.SetStateAction<DraftState>>;
  locked?: boolean;
  lineNo?: string;
  supplierOptions?: PoCatalogSupplier[];
  catalogItems?: PoCatalogItem[];
  itemGroups?: { label: string; options: PoCatalogItem[] }[];
  onCommit?: () => void;
}) {
  return (
    <>
      {fields.map((field) => {
        const showLineNo = lineNo && field.col === COL.name;
        return (
          <Fragment key={field.col}>
            {showLineNo ? <LineNoCell n={lineNo} /> : null}
            <div className={`min-w-0 max-w-full ${field.boxClass}`}>
              <EntryFieldCell
                field={field}
                mode={mode}
                values={values}
                draft={draft}
                setDraft={setDraft}
                locked={locked}
                supplierOptions={supplierOptions}
                catalogItems={catalogItems}
                itemGroups={itemGroups}
                onCommit={onCommit}
              />
            </div>
          </Fragment>
        );
      })}
    </>
  );
}

const readOnlyValueClass =
  "num flex min-h-[2.375rem] w-full max-w-full items-center justify-center px-0.5 text-center text-[0.8125rem] leading-[1.7] tabular-nums";

const MARKUP_PCT_BOX = "w-[4.75rem] shrink-0";

const CALC_BOX = "w-[5.875rem] shrink-0";
const CALC_BOX_WIDE = "w-[7rem] max-w-[7.5rem] shrink-0";
function calcBoxClass(index: number) {
  if (index === COL.paid) return CALC_BOX_WIDE;
  return CALC_BOX;
}

function formatCalcMoney(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "—";
  return displayProjectMoney(trimmed) || trimmed;
}

function CalcRow({
  headers,
  values,
  markupPct,
}: {
  headers: string[];
  values: string[];
  markupPct?: number;
}) {
  const withMarkup = formatCalcMoney(values[COL.withMarkup] ?? "");
  const markupIncrement = formatCalcMoney(values[COL.markupOnly] ?? "");
  const hintPct =
    markupPct ??
    markupPctFromRowValues(values[COL.paid] ?? "", values[COL.withMarkup] ?? "", values[COL.markupPct]) ??
    0;

  return (
    <div className="flex min-w-0 flex-wrap items-start gap-x-1 gap-y-1.5">
      {CALC_INDICES_BEFORE_MARKUP.map((index) => {
        const rawCalc = values[index]?.trim() ?? "";
        const displayValue = rawCalc ? formatCalcMoney(rawCalc) : "—";
        return (
          <CalcField
            key={index}
            label={headers[index] ?? ""}
            value={displayValue}
            emphasis={index === COL.paid}
            boxClass={calcBoxClass(index)}
            hint={rowCalcHint(index)}
          />
        );
      })}
      <CalcField
        key="markup-total"
        label={headers[COL.withMarkup] ?? PROJECT_COST_HEADERS[COL.withMarkup]}
        value={withMarkup}
        positive
        boxClass={CALC_BOX_WIDE}
        hint={markupTotalHint(hintPct)}
      />
      <CalcField
        key="markup-increment"
        label={MARKUP_INCREMENT_LABEL}
        value={markupIncrement}
        positive
        boxClass={CALC_BOX}
        hint={markupIncrementHint(hintPct)}
      />
    </div>
  );
}

function ExpenseRowRemoveButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <div className="flex shrink-0 flex-col items-center">
      <span className={`${FIELD_LABEL_SLOT} w-full`} aria-hidden />
      <GlassHintIconButton
        hint="ลบรายการ"
        ariaLabel="ลบรายการ"
        className="glass-btn-danger min-h-[2.375rem] min-w-11 shrink-0"
        disabled={disabled}
        onClick={onClick}
      >
        <DeleteTrashGlyph size={18} />
      </GlassHintIconButton>
    </div>
  );
}

function ProjectMarkupPctSlot({
  mode,
  label,
  markupPct,
  calcValues,
  disabled,
  onMarkupPctChange,
}: {
  mode: "read" | "edit";
  label: string;
  markupPct?: number;
  calcValues: string[];
  disabled?: boolean;
  onMarkupPctChange?: (value: number) => void;
}) {
  const derived =
    markupPct ??
    markupPctFromRowValues(calcValues[COL.paid] ?? "", calcValues[COL.withMarkup] ?? "", calcValues[COL.markupPct]) ??
    0;

  if (mode === "edit" && onMarkupPctChange != null && markupPct != null) {
    return (
      <CalcMarkupPctField
        label={label}
        value={markupPct}
        disabled={disabled}
        onChange={onMarkupPctChange}
      />
    );
  }

  const display = `${formatMarkupPctText(derived)} %`;
  return (
    <div className={`flex min-w-0 max-w-full shrink-0 flex-col items-center ${MARKUP_PCT_BOX}`}>
      <GlassHintTruncated
        text={label}
        multiline
        className={`${FIELD_LABEL_SLOT} w-full justify-center px-0.5 text-center text-xs leading-snug text-muted line-clamp-2`}
        wrapperClassName="w-full"
      />
      <p className="project-expense-readout num flex min-h-[2.375rem] w-full items-center justify-center rounded-xl bg-[var(--glass-fill-subtle)] px-1 text-center text-[0.8125rem] leading-[1.7] tabular-nums text-ink">
        {display}
      </p>
    </div>
  );
}

function formatMarkupPctText(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const fixed = value.toFixed(2);
  return fixed.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "") || "0";
}

function CalcMarkupPctField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  const [text, setText] = useState(() => formatMarkupPctText(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) queueMicrotask(() => setText(formatMarkupPctText(value)));
  }, [focused, value]);

  const commit = (raw: string) => {
    const sanitized = sanitizeDecimalFieldInput(raw);
    if (sanitized === "" || sanitized === ".") {
      onChange(0);
      setText("0");
      return;
    }
    const next = Number(sanitized);
    if (!Number.isFinite(next)) return;
    const clamped = Math.min(999, Math.max(0, next));
    onChange(clamped);
    setText(formatMarkupPctText(clamped));
  };

  return (
    <div className={`min-w-0 max-w-full ${MARKUP_PCT_BOX}`}>
      <GlassHintTruncated
        text={label}
        multiline
        className={`${FIELD_LABEL_SLOT} w-full justify-center text-center text-xs leading-snug text-muted line-clamp-2`}
        wrapperClassName="w-full"
      />
      <div
        className={`${markupPctShell}${disabled ? " opacity-40" : ""}`}
        data-markup-pct-shell
      >
        <input
          className="num min-w-[1ch] max-w-[calc(100%-1rem)] border-0 bg-transparent p-0 text-center text-[0.8125rem] leading-[1.7] text-ink outline-none shadow-none"
          style={{ width: `${Math.max(text.length, 1)}ch` }}
          inputMode="decimal"
          value={text}
          disabled={disabled}
          aria-label={label}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            commit(text);
          }}
          onChange={(event) => {
            const raw = sanitizeDecimalFieldInput(event.target.value);
            setText(raw);
            if (raw === "" || raw === ".") {
              onChange(0);
              return;
            }
            const next = Number(raw);
            if (!Number.isFinite(next)) return;
            onChange(Math.min(999, Math.max(0, next)));
          }}
        />
        <span className="num shrink-0 pl-0.5 text-[0.8125rem] leading-[1.7] tabular-nums text-ink" aria-hidden>
          %
        </span>
      </div>
    </div>
  );
}

function CalcField({
  label,
  value,
  emphasis,
  destructive,
  positive,
  boxClass,
  hint,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
  destructive?: boolean;
  positive?: boolean;
  boxClass: string;
  hint?: string;
}) {
  return (
    <div className={`flex min-w-0 max-w-full flex-col items-center ${boxClass}`}>
      <GlassHintTruncated
        text={label}
        multiline
        className={`${FIELD_LABEL_SLOT} w-full justify-center px-0 text-center text-xs leading-snug text-muted line-clamp-2`}
        wrapperClassName="w-full"
      />
      <ProjectCalcFormulaHint formula={hint} wrapperClassName="flex w-full min-w-0 justify-center">
        <p
          className={`${readOnlyValueClass} !px-0 ${hint ? "cursor-help " : ""}${
            value === "—"
              ? "text-muted"
              : positive
                ? "text-[var(--ok)]"
                : destructive
                  ? "text-[var(--color-destructive)]"
                  : emphasis
                    ? "text-ink"
                    : "text-ink"
          }`}
        >
          <span className="block max-w-full truncate">{value}</span>
        </p>
      </ProjectCalcFormulaHint>
    </div>
  );
}

const LINE_NO_BOX = "w-[1.75rem] shrink-0";

function LineNoCell({ n }: { n: string }) {
  return (
    <div className={`min-w-0 max-w-full ${LINE_NO_BOX}`}>
      <span className={`${FIELD_LABEL_SLOT} w-full`} aria-hidden />
      <p className="num flex min-h-[2.375rem] items-center justify-center text-center text-[0.8125rem] leading-[1.7] tabular-nums text-muted">
        {n}
      </p>
    </div>
  );
}

function LineBadge({ n }: { n: string }) {
  return (
    <span className="num flex min-h-[2.375rem] w-[1.75rem] shrink-0 items-center justify-center text-[0.8125rem] leading-[1.7] tabular-nums text-muted">
      {n}
    </span>
  );
}