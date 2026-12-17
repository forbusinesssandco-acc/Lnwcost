"use client";

import {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react";
import { GlassHint } from "@/components/glass-hint";
import { GlassSelect, type GlassSelectOption } from "@/components/glass-select";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { Button, Field, FieldInlineError, PageHeader, TextInput, focusRing } from "@/components/ui";
import {
  FORMULA_TOKEN_CHUNK_RE,
  formulaTokenSpans,
  formatDocNumberFromRule,
  validateCompanyDocNumberRules,
  withDefaultDocNumberRules,
  type CompanyDocNumberRules,
  type DocNumberRule,
} from "@/lib/po/doc-number-rules";
import { ISSUED_DOC_KINDS, type IssuedDocKind } from "@/constants/sheets";
import { issuedDocKindLabel } from "@/lib/po/issued-doc-labels";
import { localCalendarIsoDate, normalizeFlexibleDate } from "@/lib/dates";

const compactField = "doc-rule-compact !min-h-9 rounded-xl text-sm";

const insertBtnClass = `glass-chip inline-flex h-9 w-[4.5rem] shrink-0 items-center justify-center rounded-xl text-xs text-ink touch-manipulation ${focusRing}`;

const YEAR_FORMULA_OPTIONS: GlassSelectOption[] = [
  { value: "[BEYY]", label: "ปี พ.ศ. สั้น" },
  { value: "[BEYYYY]", label: "ปี พ.ศ. ยาว" },
  { value: "[CEYY]", label: "ปี ค.ศ. สั้น" },
  { value: "[YYYY]", label: "ปี ค.ศ. ยาว" },
];

const SEQ_PAD_OPTIONS: GlassSelectOption[] = [1, 2, 3, 4].map((digits) => ({
  value: String(digits),
  label: `${digits} หลัก`,
}));

const FORMULA_TOKEN_LABELS: Record<string, string> = {
  "[PREFIX]": "ตัวย่อ",
  "{PREFIX}": "ตัวย่อ",
  "[MM]": "เดือน",
  "{MM}": "เดือน",
  "[DD]": "วัน",
  "{DD}": "วัน",
  "[SEQ]": "ลำดับ",
  "{SEQ}": "ลำดับ",
  "[YY]": "ปี ค.ศ. สั้น",
  "{YY}": "ปี ค.ศ. สั้น",
};

for (const opt of YEAR_FORMULA_OPTIONS) {
  FORMULA_TOKEN_LABELS[opt.value] = opt.label;
  FORMULA_TOKEN_LABELS[`{${opt.value.slice(1, -1)}}`] = opt.label;
}

function tokenDisplayLabel(token: string): string {
  return FORMULA_TOKEN_LABELS[token] ?? FORMULA_TOKEN_LABELS[token.toUpperCase()] ?? token;
}

function seqPadClamped(rule: DocNumberRule): number {
  const n = Math.floor(rule.seqPad);
  if (n < 1) return 1;
  if (n > 4) return 4;
  return n;
}

function FormulaTokenInsertBar({
  formula,
  onFormula,
  onAfterInsert,
}: {
  formula: string;
  onFormula: (next: string) => void;
  onAfterInsert?: () => void;
}) {
  const [yearPick, setYearPick] = useState("");

  function insert(token: string) {
    onFormula(`${formula}${token}`);
    onAfterInsert?.();
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <GlassHint hint="[PREFIX]" wrapperClassName="shrink-0">
        <button type="button" className={insertBtnClass} onClick={() => insert("[PREFIX]")}>
          ตัวย่อ
        </button>
      </GlassHint>
      <div className="w-[4.5rem] shrink-0">
        <GlassSelect
          value={yearPick}
          placeholder="ปี"
          aria-label="แทรกรูปแบบปีในสูตร"
          className={compactField}
          menuMinWidth={152}
          options={YEAR_FORMULA_OPTIONS}
          onChange={(token) => {
            insert(token);
            setYearPick("");
          }}
        />
      </div>
      <GlassHint hint="[MM]" wrapperClassName="shrink-0">
        <button type="button" className={insertBtnClass} onClick={() => insert("[MM]")}>
          เดือน
        </button>
      </GlassHint>
      <GlassHint hint="[DD]" wrapperClassName="shrink-0">
        <button type="button" className={insertBtnClass} onClick={() => insert("[DD]")}>
          วัน
        </button>
      </GlassHint>
      <GlassHint hint="[SEQ]" wrapperClassName="shrink-0">
        <button type="button" className={insertBtnClass} onClick={() => insert("[SEQ]")}>
          ลำดับ
        </button>
      </GlassHint>
    </div>
  );
}

function patchRule(rules: CompanyDocNumberRules, kind: IssuedDocKind, patch: Partial<DocNumberRule>): CompanyDocNumberRules {
  return { ...rules, [kind]: { ...rules[kind], ...patch } };
}

function splitFormulaDisplay(formula: string): { text: string; token: boolean }[] {
  const out: { text: string; token: boolean }[] = [];
  let last = 0;
  const re = new RegExp(FORMULA_TOKEN_CHUNK_RE.source, "gi");
  let match: RegExpExecArray | null;
  while ((match = re.exec(formula)) !== null) {
    if (match.index > last) out.push({ text: formula.slice(last, match.index), token: false });
    out.push({ text: match[0], token: true });
    last = match.index + match[0].length;
  }
  if (last < formula.length) out.push({ text: formula.slice(last), token: false });
  return out;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const FORMULA_PART_GAP =
  '<span class="doc-rule-formula-gap" contenteditable="false" aria-hidden="true">\u00a0</span>';

function isFormulaGap(node: Node): boolean {
  return node instanceof HTMLElement && node.classList.contains("doc-rule-formula-gap");
}

function canonicalNodeLength(node: ChildNode): number {
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? "").length;
  if (!(node instanceof HTMLElement)) return 0;
  if (isFormulaGap(node)) return 0;
  const token = node.getAttribute("data-formula-token");
  if (token) return token.length;
  return (node.textContent ?? "").length;
}

function formulaToEditableHtml(formula: string): string {
  if (!formula) return "";
  const parts = splitFormulaDisplay(formula);
  return parts
    .map((part) => {
      if (!part.token) return escapeHtml(part.text);
      const canonical = part.text;
      const label = tokenDisplayLabel(canonical);
      const attr = escapeHtml(canonical).replace(/"/g, "&quot;");
      return `<span class="doc-rule-formula-token" contenteditable="false" data-formula-token="${attr}">${escapeHtml(label)}</span>`;
    })
    .join(FORMULA_PART_GAP);
}

function serializeFormulaEl(element: HTMLElement): string {
  let out = "";
  for (const node of element.childNodes) {
    if (isFormulaGap(node)) continue;
    if (node.nodeType === Node.TEXT_NODE) out += node.textContent ?? "";
    else if (node instanceof HTMLElement) {
      const token = node.getAttribute("data-formula-token");
      if (token) out += token;
      else if (!isFormulaGap(node)) out += node.textContent ?? "";
    }
  }
  return out.replace(/\u00a0/g, " ");
}

function getCaretOffsetCanonical(element: HTMLElement): number {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return 0;
  const range = selection.getRangeAt(0);
  if (!element.contains(range.startContainer)) return serializeFormulaEl(element).length;

  let canonical = 0;
  for (const node of element.childNodes) {
    if (node === range.startContainer || node.contains(range.startContainer)) {
      if (isFormulaGap(node)) return canonical;
      if (node.nodeType === Node.TEXT_NODE) return canonical + range.startOffset;
      if (node instanceof HTMLElement) {
        const token = node.getAttribute("data-formula-token");
        if (token) {
          if (range.startContainer === node) return canonical + (range.startOffset > 0 ? token.length : 0);
          return canonical + token.length;
        }
      }
      return canonical;
    }
    canonical += canonicalNodeLength(node);
  }
  return canonical;
}

function setCaretOffsetCanonical(element: HTMLElement, offset: number): void {
  const selection = window.getSelection();
  if (!selection) return;
  let canonical = 0;
  for (const node of element.childNodes) {
    const len = canonicalNodeLength(node);
    if (isFormulaGap(node)) {
      if (offset === canonical) {
        const range = document.createRange();
        range.selectNodeContents(node);
        range.collapse(false);
        selection.removeAllRanges();
        selection.addRange(range);
        return;
      }
      continue;
    }
    if (node.nodeType === Node.TEXT_NODE) {
      if (canonical + len >= offset) {
        const range = document.createRange();
        range.setStart(node, offset - canonical);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
        return;
      }
      canonical += len;
    } else if (node instanceof HTMLElement) {
      const token = node.getAttribute("data-formula-token");
      if (token) {
        if (offset <= canonical) {
          const range = document.createRange();
          range.setStartBefore(node);
          range.collapse(true);
          selection.removeAllRanges();
          selection.addRange(range);
          return;
        }
        if (offset <= canonical + token.length) {
          const range = document.createRange();
          range.setStartAfter(node);
          range.collapse(true);
          selection.removeAllRanges();
          selection.addRange(range);
          return;
        }
        canonical += token.length;
      }
    }
  }
  const range = document.createRange();
  range.selectNodeContents(element);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
}

function paintFormulaEditor(element: HTMLElement, formula: string, caret?: number): void {
  element.innerHTML = formulaToEditableHtml(formula) || "<br>";
  if (caret != null) setCaretOffsetCanonical(element, Math.min(caret, formula.length));
}

function removeTokenAtCaret(
  formula: string,
  caret: number,
  key: "Backspace" | "Delete",
): { next: string; caret: number } | null {
  const spans = formulaTokenSpans(formula);
  if (key === "Backspace") {
    for (const span of spans) {
      if (caret === span.end || (caret > span.start && caret <= span.end)) {
        return { next: formula.slice(0, span.start) + formula.slice(span.end), caret: span.start };
      }
    }
  } else {
    for (const span of spans) {
      if (caret === span.start || (caret >= span.start && caret < span.end)) {
        return { next: formula.slice(0, span.start) + formula.slice(span.end), caret: span.start };
      }
    }
  }
  return null;
}

const DOC_RULE_FORMULA_UNDO_MAX = 48;

function isFormulaUndoChord(event: KeyboardEvent<HTMLDivElement>): boolean {
  if (!(event.ctrlKey || event.metaKey) || event.shiftKey) return false;
  return event.code === "KeyZ" || event.key === "z" || event.key === "Z";
}

function isFormulaRedoChord(event: KeyboardEvent<HTMLDivElement>): boolean {
  if (!(event.ctrlKey || event.metaKey)) return false;
  if (event.key === "y" || event.key === "Y") return true;
  return (
    event.shiftKey &&
    (event.code === "KeyZ" || event.key === "z" || event.key === "Z")
  );
}

const DocRuleFormulaInput = forwardRef<
  HTMLDivElement,
  { id: string; value: string; maxLength: number; onChange: (next: string) => void }
>(function DocRuleFormulaInput({ id, value, maxLength, onChange }, ref) {
  const editRef = useRef<HTMLDivElement>(null);
  const undoRef = useRef<string[]>([]);
  const redoRef = useRef<string[]>([]);
  const committedRef = useRef(value);
  useImperativeHandle(ref, () => editRef.current as HTMLDivElement);

  useLayoutEffect(() => {
    const el = editRef.current;
    if (!el) return;
    const current = serializeFormulaEl(el);
    if (current === value) return;
    paintFormulaEditor(el, value, value.length);
  }, [value]);

  useEffect(() => {
    if (committedRef.current === value) return;
    const prev = committedRef.current;
    if (undoRef.current.length >= DOC_RULE_FORMULA_UNDO_MAX) undoRef.current.shift();
    undoRef.current.push(prev);
    redoRef.current = [];
    committedRef.current = value;
  }, [value]);

  function pushFormula(next: string, caret: number, fromHistory: boolean) {
    const el = editRef.current;
    if (!el) return;
    const prev = committedRef.current;
    if (!fromHistory && next !== prev) {
      if (undoRef.current.length >= DOC_RULE_FORMULA_UNDO_MAX) undoRef.current.shift();
      undoRef.current.push(prev);
      redoRef.current = [];
    }
    committedRef.current = next;
    paintFormulaEditor(el, next, caret);
    onChange(next);
  }

  function handleInput() {
    const el = editRef.current;
    if (!el) return;
    const caret = getCaretOffsetCanonical(el);
    const next = serializeFormulaEl(el).slice(0, maxLength);
    pushFormula(next, caret, false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (isFormulaUndoChord(event)) {
      event.preventDefault();
      event.stopPropagation();
      const prior = undoRef.current.pop();
      if (prior != null) {
        if (redoRef.current.length >= DOC_RULE_FORMULA_UNDO_MAX) redoRef.current.shift();
        redoRef.current.push(committedRef.current);
        pushFormula(prior, prior.length, true);
      }
      return;
    }
    if (isFormulaRedoChord(event)) {
      event.preventDefault();
      event.stopPropagation();
      const next = redoRef.current.pop();
      if (next != null) {
        if (undoRef.current.length >= DOC_RULE_FORMULA_UNDO_MAX) undoRef.current.shift();
        undoRef.current.push(committedRef.current);
        pushFormula(next, next.length, true);
      }
      return;
    }

    if (event.key !== "Backspace" && event.key !== "Delete") return;
    const el = editRef.current;
    if (!el) return;
    const selection = window.getSelection();
    if (!selection || !selection.isCollapsed) return;
    const caret = getCaretOffsetCanonical(el);
    const current = serializeFormulaEl(el);
    const removed = removeTokenAtCaret(current, caret, event.key);
    if (!removed) return;
    event.preventDefault();
    pushFormula(removed.next, removed.caret, false);
  }

  function onPaste(event: ClipboardEvent<HTMLDivElement>) {
    event.preventDefault();
    const text = event.clipboardData.getData("text/plain").replace(/\r?\n/g, "");
    const el = editRef.current;
    if (!el) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    sel.deleteFromDocument();
    sel.getRangeAt(0).insertNode(document.createTextNode(text));
    handleInput();
  }

  return (
    <div
      ref={editRef}
      id={id}
      role="textbox"
      aria-multiline="false"
      contentEditable
      suppressContentEditableWarning
      dir="ltr"
      className="doc-rule-formula glass-chip w-full overflow-x-auto whitespace-pre rounded-xl px-3 text-sm text-ink outline-none focus:border-emerald/40 focus:ring-2 focus:ring-emerald/15"
      onInput={handleInput}
      onKeyDownCapture={onKeyDown}
      onPaste={onPaste}
    />
  );
});

function KindRulePanel({
  rule,
  previewDate,
  onChange,
}: {
  rule: DocNumberRule;
  previewDate: string;
  onChange: (next: DocNumberRule) => void;
}) {
  const formulaId = useId();
  const issuerNameId = useId();
  const previewId = useId();
  const formulaInputRef = useRef<HTMLDivElement>(null);
  const preview = useMemo(() => {
    const iso = normalizeFlexibleDate(previewDate) || "2026-11-20";
    const padded = { ...rule, seqPad: seqPadClamped(rule) };
    return formatDocNumberFromRule(padded, iso, 1);
  }, [previewDate, rule]);

  const seqPad = seqPadClamped(rule);

  return (
    <div className="space-y-0">
      <section className="border-b border-[var(--line)] pb-3" aria-label="ตัวย่อและลำดับ">
        <div className="doc-rule-kind-grid">
          <div className="min-w-0">
            <Field label="ตัวย่อ" htmlFor="doc-rule-prefix">
              <TextInput
                id="doc-rule-prefix"
                className={`${compactField} w-full text-center`}
                value={rule.prefix}
                maxLength={20}
                onChange={(event) => onChange({ ...rule, prefix: event.target.value })}
              />
            </Field>
          </div>
          <div className="min-w-0">
            <Field label="หลักลำดับ" htmlFor="doc-rule-seq-pad">
              <GlassSelect
                id="doc-rule-seq-pad"
                value={String(seqPad)}
                aria-label="หลักลำดับ"
                className={`${compactField} w-full`}
                options={SEQ_PAD_OPTIONS}
                onChange={(value) => {
                  const next = Number.parseInt(value, 10);
                  if (Number.isFinite(next)) onChange({ ...rule, seqPad: next });
                }}
              />
            </Field>
          </div>
          <div className="min-w-0">
            <Field label="ชื่อผู้ออกเอกสารหลัก" htmlFor={issuerNameId}>
              <TextInput
                id={issuerNameId}
                className={`${compactField} w-full`}
                value={rule.issuerName ?? ""}
                maxLength={120}
                placeholder="ถ้าว่างจะใช้ชื่อในตั้งค่าบริษัท"
                onChange={(event) => onChange({ ...rule, issuerName: event.target.value })}
              />
            </Field>
          </div>
          <div className="min-w-0">
            <Field label="ตัวอย่าง" htmlFor={previewId}>
              <TextInput
                id={previewId}
                readOnly
                tabIndex={-1}
                aria-readonly
                className={`${compactField} w-full truncate`}
                dir="ltr"
                value={preview || "—"}
              />
            </Field>
          </div>
        </div>
      </section>

      <section
        className="mt-3 space-y-2 rounded-2xl border border-[var(--line)] bg-[var(--glass-fill-subtle)] p-3"
        aria-label="สูตรเลขที่"
      >
        <Field label="สูตร" htmlFor={formulaId}>
          <DocRuleFormulaInput
            ref={formulaInputRef}
            id={formulaId}
            value={rule.formula}
            maxLength={200}
            onChange={(formula) => onChange({ ...rule, formula })}
          />
        </Field>
        <p className="text-xs text-muted">พิมพ์คั่นสัญลักษณ์พิเศษระหว่างสูตรได้</p>
        <FormulaTokenInsertBar
          formula={rule.formula}
          onFormula={(formula) => onChange({ ...rule, formula })}
          onAfterInsert={() => formulaInputRef.current?.focus()}
        />
      </section>
    </div>
  );
}

function DocNumberRulesForm({
  rules,
  onChange,
  onValidationError,
  initialKind,
}: {
  rules: CompanyDocNumberRules;
  onChange: (rules: CompanyDocNumberRules) => void;
  onValidationError?: (message: string | null) => void;
  initialKind?: IssuedDocKind;
}) {
  const [activeKind, setActiveKind] = useState<IssuedDocKind>(
    initialKind && ISSUED_DOC_KINDS.includes(initialKind) ? initialKind : ISSUED_DOC_KINDS[0],
  );

  useEffect(() => {
    if (!ISSUED_DOC_KINDS.includes(activeKind)) {
      queueMicrotask(() => setActiveKind(ISSUED_DOC_KINDS[0]));
    }
  }, [activeKind]);
  const todayIso = localCalendarIsoDate();

  function updateRules(next: CompanyDocNumberRules) {
    onValidationError?.(validateCompanyDocNumberRules(next));
    onChange(next);
  }

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-sm font-normal text-ink">ชนิดเอกสาร</h2>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="ชนิดเอกสาร">
        {ISSUED_DOC_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            role="tab"
            aria-selected={activeKind === kind}
            className={`rounded-full px-3 py-1.5 text-xs text-ink touch-manipulation ${focusRing} ${
              activeKind === kind ? "bg-[var(--tone-positive-bg)]" : "glass-chip"
            }`}
            onClick={() => setActiveKind(kind)}
          >
            {issuedDocKindLabel(kind)}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="pt-1">
        <KindRulePanel
          key={activeKind}
          rule={rules[activeKind]}
          previewDate={todayIso}
          onChange={(rule) => updateRules(patchRule(rules, activeKind, rule))}
        />
      </div>
    </div>
  );
}

/** ปุ่มในฟอร์มบริษัท + สรุปสั้น */
export function CompanyDocNumberRulesEntry({ onOpen }: { onOpen: () => void }) {
  return (
    <section className="company-form-section mt-3 space-y-2 border-t border-[var(--line)] pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex shrink-0 text-ink" aria-hidden>
            <LucideGlyph icon={UiIcons.docNumber} size={22} />
          </span>
          <h2 className="truncate font-normal text-ink">รูปแบบเอกสาร</h2>
        </div>
        <button
          type="button"
          className={`glass-chip inline-flex min-h-10 shrink-0 items-center rounded-xl px-3 text-sm text-ink touch-manipulation ${focusRing}`}
          onClick={onOpen}
        >
          ตั้งรูปแบบ
        </button>
      </div>
    </section>
  );
}

export function CompanyDocNumberRulesModal({
  open,
  onDismiss,
  rules,
  onConfirm,
  onValidationError,
  initialKind,
}: {
  open: boolean;
  onDismiss: () => void;
  rules: CompanyDocNumberRules;
  onConfirm: (rules: CompanyDocNumberRules) => void;
  onValidationError?: (message: string | null) => void;
  initialKind?: IssuedDocKind;
}) {
  const [localRules, setLocalRules] = useState(() => withDefaultDocNumberRules(rules));
  const [inlineError, setInlineError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setLocalRules(withDefaultDocNumberRules(rules));
      setInlineError(null);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rules: snapshot when overlay opens only
  }, [open]);

  function reportValidation(message: string | null) {
    setInlineError(message);
    onValidationError?.(message);
  }

  function dismissWithoutSave() {
    reportValidation(null);
    onDismiss();
  }

  return (
    <DismissibleOverlay
      open={open}
      onDismiss={dismissWithoutSave}
      zIndexClass="z-[110]"
      contentClassName="mx-auto w-full max-w-[min(34rem,calc(100%-0.5rem))]"
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label="รูปแบบเลขที่เอกสาร"
        className="company-form-shell glass-card flex h-auto flex-col overflow-visible rounded-3xl px-3 pt-4 sm:px-5"
        onSubmit={(event) => {
          event.preventDefault();
          const message = validateCompanyDocNumberRules(localRules);
          reportValidation(message);
          if (message) return;
          onConfirm(withDefaultDocNumberRules(localRules));
          reportValidation(null);
          onDismiss();
        }}
      >
        <header className="shrink-0 border-b border-[var(--line)] pb-3">
          <PageHeader title="รูปแบบเลขที่เอกสาร" icon={UiIcons.docNumber} />
        </header>
        <div className="company-form-body flex flex-col py-3 [&_label>span]:text-sm [&_input.lnw-text-input]:text-sm">
          <DocNumberRulesForm
            key={initialKind ?? ISSUED_DOC_KINDS[0]}
            rules={localRules}
            onChange={setLocalRules}
            onValidationError={reportValidation}
            initialKind={initialKind}
          />
        </div>
        <footer className="company-form-footer flex shrink-0 flex-col gap-2 border-t border-[var(--line)] py-3">
          <FieldInlineError align="center">{inlineError}</FieldInlineError>
          <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="danger"
            className="min-h-10 min-w-[5.5rem] rounded-2xl px-3 text-sm"
            onClick={dismissWithoutSave}
          >
            ยกเลิก
          </Button>
          <Button type="submit" variant="confirm" className="min-h-10 min-w-[5.5rem] rounded-2xl px-3 text-sm">
            บันทึก
          </Button>
          </div>
        </footer>
      </form>
    </DismissibleOverlay>
  );
}