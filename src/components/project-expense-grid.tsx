"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { PROJECT_COST_HEADERS } from "@/constants/projects";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { SheetSuggest } from "@/components/sheet-suggest";
import { GlassHintIconButton, TextInput, ThaiDateInput } from "@/components/ui";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { useSheetCatalog } from "@/hooks/use-sheet-catalog";
import type { PoCatalogItem, PoCatalogSupplier } from "@/lib/sheets/google";
import { formatDisplayDate, localCalendarIsoDate } from "@/lib/dates";
import {
  paidWithMarkupTotal,
  previewManualProjectCostRow,
  summarizeProjectExpenseRows,
  type ProjectExpenseTotals,
} from "@/lib/projects/expense-rows";
import { sanitizeDecimalFieldInput } from "@/lib/quick-compare";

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
} as const;

const CALC_INDICES = [COL.vatUnit, COL.vatLine, COL.subtotal, COL.paid, COL.withMarkup, COL.markupOnly] as const;
const MARKUP_INDICES = new Set<number>([COL.withMarkup, COL.markupOnly]);

const entryInput =
  "project-expense-entry !m-0 !w-full !rounded-2xl !border !border-[var(--line)] !bg-[var(--glass-fill-subtle)] shadow-none focus:!ring-1 focus:!ring-emerald/25";

const entryDateInput = `${entryInput} num !text-center !w-full !max-w-full`;

const suggestEntryInput = `${entryInput} glass-combobox-field !text-left`;

const markupPctShell = `glass-chip flex w-full items-center justify-center gap-1 ${entryInput} focus-within:!ring-1 focus-within:!ring-emerald/25`;

/** ความสูงหัวช่องร่วมกัน — แถวค่าอยู่แนวเดียวกับช่องกรอก */
const FIELD_LABEL_SLOT = "mb-0.5 flex min-h-8 items-end";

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

const ENTRY_FIELDS: EntryFieldSpec[] = [
  {
    col: COL.name,
    label: () => PROJECT_COST_HEADERS[COL.name]!,
    boxClass: "min-w-[14rem] w-[18rem] max-w-[22rem] shrink-0",
    labelLeft: true,
    suggest: "item",
    row: 1,
  },
  { col: COL.quantity, label: () => PROJECT_COST_HEADERS[COL.quantity]!, boxClass: "w-[3.75rem] shrink-0", decimal: true, row: 1 },
  { col: COL.unitEx, label: () => PROJECT_COST_HEADERS[COL.unitEx]!, boxClass: "w-[5.25rem] shrink-0", decimal: true, row: 1 },
  { col: COL.discount, label: () => PROJECT_COST_HEADERS[COL.discount]!, boxClass: "w-[4.5rem] shrink-0", decimal: true, row: 1 },
  {
    col: COL.supplier,
    label: () => PROJECT_COST_HEADERS[COL.supplier]!,
    boxClass: "min-w-[9rem] w-[12.5rem] max-w-[16rem] shrink-0",
    labelLeft: true,
    suggest: "supplier",
    row: 1,
  },
  {
    col: COL.note,
    label: () => PROJECT_COST_HEADERS[COL.note]!,
    boxClass: "min-w-[8rem] w-[12rem] max-w-[16rem] shrink-0",
    labelLeft: true,
    row: 1,
  },
];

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

type DraftState = {
  name: string;
  quantity: string;
  unitExVat: string;
  discount: string;
  purchaseDate: string;
  supplier: string;
  note: string;
};

const emptyDraft = (): DraftState => ({
  name: "",
  quantity: "1",
  unitExVat: "",
  discount: "",
  purchaseDate: localCalendarIsoDate(),
  supplier: "",
  note: "",
});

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

export function ProjectExpenseGrid({
  title,
  spreadsheetId,
  markupPct,
  expenses,
  disabled,
  onChange,
  onTotalsChange,
}: {
  title: string;
  spreadsheetId: string;
  markupPct: number;
  expenses: ProjectExpenseRow[];
  disabled?: boolean;
  onChange: (project: { expenses: ProjectExpenseRow[]; expenseRowCount: number }) => void;
  onTotalsChange?: (totals: ProjectExpenseTotals) => void;
}) {
  const headers = useMemo(() => [...PROJECT_COST_HEADERS], []);
  const { signedIn } = useGoogleSheets();
  const { suppliers, items } = useSheetCatalog(signedIn, spreadsheetId);
  const supplierOptions = useMemo(
    () => [...suppliers].sort((left, right) => left.name.localeCompare(right.name, "th")),
    [suppliers],
  );

  const [draft, setDraft] = useState<DraftState>(emptyDraft);
  const [markupPctDraft, setMarkupPctDraft] = useState(markupPct);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    setMarkupPctDraft(markupPct);
  }, [markupPct]);
  const [deleteRow, setDeleteRow] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteRowError, setDeleteRowError] = useState<string | null>(null);

  const itemGroups = useMemo(() => {
    if (items.length === 0) return undefined;
    const seller = draft.supplier.trim();
    if (!seller) return [{ label: "จากชีต", options: items }];
    return [
      { label: "ของซัพพลายเออร์นี้", options: items.filter((item) => item.supplierName === seller) },
      { label: "ซัพพลายเออร์อื่น", options: items.filter((item) => item.supplierName !== seller) },
    ];
  }, [draft.supplier, items]);

  const preview = useMemo(() => {
    if (!draft.unitExVat.trim() || !draft.quantity.trim()) return null;
    return previewManualProjectCostRow({
      name: draft.name.trim() || "—",
      quantity: draft.quantity,
      unitExVat: draft.unitExVat,
      discount: draft.discount,
      purchaseDate: draft.purchaseDate,
      supplier: draft.supplier,
      note: draft.note,
      markupPct: markupPctDraft,
    });
  }, [draft, markupPctDraft]);

  useEffect(() => {
    if (!onTotalsChange) return;
    const rows = expenses.map((row) => row.values);
    if (preview?.[COL.name]?.trim()) rows.push(preview);
    onTotalsChange(summarizeProjectExpenseRows(rows));
  }, [expenses, onTotalsChange, preview]);

  async function appendRow() {
    if (!draft.name.trim()) return;
    setAdding(true);
    try {
      const response = await fetch("/api/sheets/projects/expense", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spreadsheetId,
          title,
          name: draft.name,
          quantity: draft.quantity,
          unitExVat: draft.unitExVat,
          discount: draft.discount,
          purchaseDate: draft.purchaseDate,
          supplier: draft.supplier,
          note: draft.note,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        project?: { expenses: ProjectExpenseRow[]; expenseRowCount: number };
      };
      if (!response.ok || !data.project) return;
      onChange(data.project);
      setDraft(emptyDraft());
    } finally {
      setAdding(false);
    }
  }

  async function removeRow() {
    if (deleteRow == null) return;
    setDeleting(true);
    try {
      const response = await fetch("/api/sheets/projects/expense", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spreadsheetId, title, sheetRow: deleteRow }),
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
      onChange(data.project);
      setDeleteRow(null);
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
            onDelete={() => setDeleteRow(row.sheetRow)}
            deleteDisabled={disabled || deleting}
          />
        ))}
        <DraftExpenseCard
          headers={headers}
          lineNo={expenses.length + 1}
          draft={draft}
          setDraft={setDraft}
          preview={preview}
          markupPct={markupPctDraft}
          onMarkupPctChange={setMarkupPctDraft}
          adding={adding}
          disabled={disabled}
          supplierOptions={supplierOptions}
          catalogItems={items}
          itemGroups={itemGroups}
          onAppend={() => void appendRow()}
        />
      </ul>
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
    </div>
  );
}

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
  const paid = values[COL.paid]?.trim() || "—";

  return (
    <li className="glass-card rounded-2xl border border-[var(--line)] p-2.5">
      <div className="mb-2 flex min-w-0 items-center gap-2">
        <LineBadge n={lineNo} />
        <p className="min-w-0 flex-1 truncate text-sm text-ink" title={name}>
          {name}
        </p>
        <p className="num shrink-0 text-sm tabular-nums text-ink" title={headers[COL.paid]}>
          {paid}
        </p>
        <GlassHintIconButton
          hint="ลบแถว"
          ariaLabel="ลบแถว"
          className="glass-btn-danger shrink-0"
          disabled={deleteDisabled}
          onClick={onDelete}
        >
          <LucideGlyph icon={UiIcons.trash} size={18} className="text-[var(--color-destructive)]" />
        </GlassHintIconButton>
      </div>
      <EntryTier mode="read" headers={headers} calcValues={values} values={values} />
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
  adding,
  disabled,
  supplierOptions,
  catalogItems,
  itemGroups,
  onAppend,
}: {
  headers: string[];
  lineNo: number;
  draft: DraftState;
  setDraft: React.Dispatch<React.SetStateAction<DraftState>>;
  preview: string[] | null;
  markupPct: number;
  onMarkupPctChange: (value: number) => void;
  adding: boolean;
  disabled?: boolean;
  supplierOptions: PoCatalogSupplier[];
  catalogItems: PoCatalogItem[];
  itemGroups?: { label: string; options: PoCatalogItem[] }[];
  onAppend: () => void;
}) {
  const locked = disabled || adding;

  return (
    <li className="glass-card rounded-2xl border border-dashed border-[var(--line)] bg-white/50 p-2.5">
      <EntryTier
        mode="edit"
        draft={draft}
        setDraft={setDraft}
        locked={locked}
        lineNo={String(lineNo)}
        headers={headers}
        calcValues={preview ?? []}
        markupPct={markupPct}
        onMarkupPctChange={onMarkupPctChange}
        supplierOptions={supplierOptions}
        catalogItems={catalogItems}
        itemGroups={itemGroups}
        onCommit={!locked && draft.name.trim() ? onAppend : undefined}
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
}) {
  const calcRowIndent = lineNo ? "pl-[calc(1.75rem+0.5rem)]" : "";

  return (
    <div className="flex min-w-0 flex-col gap-y-1.5" aria-label="ข้อมูลกรอกและยอดคำนวณ">
      <div className="flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1.5">
        <EntryRow
          fields={ENTRY_FIELDS}
          mode={mode}
          values={values}
          draft={draft}
          setDraft={setDraft}
          locked={locked}
          lineNo={lineNo}
          supplierOptions={supplierOptions}
          catalogItems={catalogItems}
          itemGroups={itemGroups}
          onCommit={onCommit}
        />
        <div className={`min-w-0 max-w-full ${PURCHASE_DATE_FIELD.boxClass}`}>
          <EntryFieldCell
            field={PURCHASE_DATE_FIELD}
            mode={mode}
            values={values}
            draft={draft}
            setDraft={setDraft}
            locked={locked}
          />
        </div>
      </div>
      <div className={`flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1.5 ${calcRowIndent}`}>
        <CalcRow
          headers={headers}
          values={calcValues}
          mode={mode}
          markupPct={markupPct}
          onMarkupPctChange={onMarkupPctChange}
          locked={locked}
        />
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
  return (
    <>
      <span
        className={`${FIELD_LABEL_SLOT} w-full truncate text-xs text-muted ${
          field.labelLeft ? "justify-start text-left" : "justify-center text-center"
        }`}
        title={field.label()}
      >
        {field.label()}
      </span>
      {mode === "read" ? (
        <p
          className={`flex min-h-[2.875rem] items-center truncate rounded-2xl border border-[var(--line)] bg-[var(--glass-fill-subtle)] px-2 py-1.5 text-[0.8125rem] leading-[1.7] text-ink ${
            field.date ? "num text-center tabular-nums" : field.decimal ? "num text-center tabular-nums" : "text-left"
          }`}
          title={values?.[field.col]?.trim() || undefined}
        >
          {field.date
            ? formatDisplayDate(values?.[field.col]?.trim() ?? "", "/") || values?.[field.col]?.trim() || "—"
            : values?.[field.col]?.trim() || "—"}
        </p>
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
          optionDetail={(party) => [party.taxId, party.phone].filter((part) => part.trim()).join(" · ")}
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
            [item.supplierName, item.unit, item.unitPrice].filter((part) => part.trim()).join(" · ")
          }
          onChange={(value) => setDraft?.((prev) => ({ ...prev, name: value }))}
          onPick={(item) =>
            setDraft?.((prev) => ({
              ...prev,
              name: item.name,
              unitExVat: prev.unitExVat.trim() || item.unitPrice.trim() || prev.unitExVat,
              supplier: prev.supplier.trim() || item.supplierName.trim() || prev.supplier,
            }))
          }
        />
      ) : (
        <TextInput
          className={`${entryInput} ${field.decimal ? "num !text-center" : "!text-left"}`}
          value={draftField(field.col, draft!)}
          onChange={(e) => {
            const raw = e.target.value;
            const next = field.decimal ? sanitizeDecimalFieldInput(raw) : raw;
            setDraft?.((p) => ({ ...p, ...patchDraft(field.col, next) }));
          }}
          disabled={locked}
          inputMode={field.decimal ? "decimal" : "text"}
          maxLength={field.decimal ? 14 : undefined}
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
  "num flex min-h-[2.875rem] items-center justify-center truncate px-0.5 text-center text-[0.8125rem] leading-[1.7] tabular-nums";

const CALC_BOX = "w-[5.25rem] shrink-0";
const CALC_BOX_WIDE = "min-w-[6.5rem] w-[7.25rem] max-w-[9rem] shrink-0";
function calcBoxClass(index: number) {
  if (index === COL.paid) return CALC_BOX_WIDE;
  return CALC_BOX;
}

function CalcRow({
  headers,
  values,
  mode,
  markupPct,
  onMarkupPctChange,
  locked,
}: {
  headers: string[];
  values: string[];
  mode: "read" | "edit";
  markupPct?: number;
  onMarkupPctChange?: (value: number) => void;
  locked?: boolean;
}) {
  return (
    <>
      {CALC_INDICES.map((index) => {
        if (mode === "edit" && index === COL.withMarkup && onMarkupPctChange != null && markupPct != null) {
          return (
            <CalcMarkupPctField
              key={index}
              label={headers[index] ?? ""}
              value={markupPct}
              disabled={locked}
              onChange={onMarkupPctChange}
            />
          );
        }
        const displayValue =
          mode === "edit" && index === COL.markupOnly && markupPct != null
            ? paidWithMarkupTotal(values[COL.paid]?.trim() ?? "", markupPct) || "—"
            : values[index]?.trim() || "—";

        return (
          <CalcField
            key={index}
            label={headers[index] ?? ""}
            value={displayValue}
            emphasis={index === COL.paid}
            destructive={MARKUP_INDICES.has(index)}
            boxClass={calcBoxClass(index)}
          />
        );
      })}
    </>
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
    if (!focused) setText(formatMarkupPctText(value));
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
    <div className={`min-w-0 max-w-full ${CALC_BOX}`}>
      <span
        className={`${FIELD_LABEL_SLOT} w-full justify-center text-center text-xs leading-snug text-muted line-clamp-2`}
        title={label}
      >
        {label}
      </span>
      <div
        className={`${markupPctShell}${disabled ? " opacity-40" : ""}`}
        data-markup-pct-shell
      >
        <input
          className="num min-w-[1ch] max-w-[calc(100%-1.25rem)] border-0 bg-transparent p-0 text-center text-[0.8125rem] leading-[1.7] text-ink outline-none shadow-none"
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
  boxClass,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
  destructive?: boolean;
  boxClass: string;
}) {
  return (
    <div className={`min-w-0 max-w-full ${boxClass}`}>
      <span
        className={`${FIELD_LABEL_SLOT} w-full justify-center text-center text-xs leading-snug text-muted line-clamp-2`}
        title={label}
      >
        {label}
      </span>
      <p
        className={`${readOnlyValueClass} ${
          value === "—"
            ? "text-muted"
            : destructive
              ? "text-[var(--color-destructive)]"
              : emphasis
                ? "font-medium text-ink"
                : "text-ink"
        }`}
        title={value}
      >
        {value}
      </p>
    </div>
  );
}

const LINE_NO_BOX = "w-[1.75rem] shrink-0";

function LineNoCell({ n }: { n: string }) {
  return (
    <div className={`min-w-0 max-w-full ${LINE_NO_BOX}`}>
      <span className={`${FIELD_LABEL_SLOT} w-full`} aria-hidden />
      <p className="num flex min-h-[2.875rem] items-center justify-center text-center text-[0.8125rem] leading-[1.7] tabular-nums text-muted">
        {n}
      </p>
    </div>
  );
}

function LineBadge({ n }: { n: string }) {
  return (
    <span className="num flex min-h-[2.875rem] w-[1.75rem] shrink-0 items-center justify-center text-[0.8125rem] leading-[1.7] tabular-nums text-muted">
      {n}
    </span>
  );
}