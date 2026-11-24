"use client";

import { AnimatePresence, useReducedMotion } from "framer-motion";
import { lnwSpringLayout, motion } from "@/components/motion-provider";
import { ChevronDown, CloudOff, Minus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type SyntheticEvent } from "react";
import { useApp } from "@/components/app-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { SheetCreateDialog } from "@/components/sheet-create-dialog";
import { ImportQuoteDocumentPreview } from "@/components/import-quote-document-preview";
import { LucideGlyph, UiIcons } from "@/components/icons";
import {
  BentoTile,
  Button,
  EditableGroupNameInput,
  editableGroupNameFieldClass,
  Field,
  focusRing,
  GlassHintIconButton,
  TextInput,
} from "@/components/ui";
import { selectedFiles } from "@/lib/capture-file-picker";
import { captureBatchMessage, ingestCaptureFiles } from "@/lib/capture-ingest";
import { ANYDOC_ACCEPT } from "@/lib/anydoc/formats-client";
import { draftToPricing } from "@/lib/draft";
import {
  deleteQueueItem,
  getQueueItem,
  putQueueItem,
  queuePreviewBlob,
  type QueueRecord,
} from "@/lib/offline/db";
import { priceBill } from "@/lib/pricing-engine";
import { quickCompareArchiveTotal } from "@/lib/quick-compare";
import type { HomeImportStackSource } from "@/lib/home-import-session";
import { SHEETS_SYNC_CHUNK } from "@/constants/sheets";
import { rememberSheet, sheetsForAccount, type LinkedSheet } from "@/lib/linked-sheets";
import { suggestedSheetTitle } from "@/lib/sheet-title";
import { formatDisplayDate, normalizeFlexibleDate } from "@/lib/dates";
import { tryDec, money } from "@/lib/money";
import { formatBaht } from "@/utils/format";

const SHEET_PRESENCE_GRACE_MS = 20_000;
const presenceCache = new Map<string, { at: number; ids: string[] }>();
type PurchasePresence = {
  purchasedSourceDocIds: string[];
  purchasedItemIdsByDoc: Record<string, string[]>;
};

const purchasePresenceCache = new Map<string, { at: number; value: PurchasePresence }>();

function todayDisplayDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return formatDisplayDate(`${now.getFullYear()}-${month}-${day}`);
}

async function fetchPurchasePresence(spreadsheetId: string, force = false): Promise<PurchasePresence | null> {
  const hit = purchasePresenceCache.get(spreadsheetId);
  if (!force && hit && Date.now() - hit.at < SHEET_PRESENCE_GRACE_MS) return hit.value;
  const response = await fetch(
    `/api/sheets/purchase?spreadsheetId=${encodeURIComponent(spreadsheetId)}`,
    { cache: "no-store" },
  );
  const data = (await response.json().catch(() => ({}))) as Partial<PurchasePresence> & { error?: string };
  if (!response.ok) return null;
  const value: PurchasePresence = {
    purchasedSourceDocIds: (data.purchasedSourceDocIds ?? []).filter(Boolean),
    purchasedItemIdsByDoc: data.purchasedItemIdsByDoc ?? {},
  };
  purchasePresenceCache.set(spreadsheetId, { at: Date.now(), value });
  return value;
}

async function fetchSheetDocIds(spreadsheetId: string, force = false): Promise<Set<string> | null> {
  const hit = presenceCache.get(spreadsheetId);
  if (!force && hit && Date.now() - hit.at < SHEET_PRESENCE_GRACE_MS) return new Set(hit.ids);
  const response = await fetch(
    `/api/sheets/history?spreadsheetId=${encodeURIComponent(spreadsheetId)}&view=ids`,
  );
  const data = (await response.json().catch(() => ({}))) as { quotes?: { docId: string }[] };
  if (!response.ok) return null;
  const ids = (data.quotes ?? []).map((row) => row.docId).filter(Boolean);
  presenceCache.set(spreadsheetId, { at: Date.now(), ids });
  return new Set(ids);
}

type QuoteView = {
  id: string;
  docId: string;
  seller: string;
  docNumber: string;
  note: string;
  fileName: string;
  driveUrl?: string;
  mimeType: string;
  blob?: Blob;
  lines: {
    rowId: string;
    name: string;
    quantity: string;
    unit: string;
    lineAmount: string;
    unitPrice: string;
  }[];
  total: number;
  totalLabel: string;
};

type SellerGroup = {
  seller: string;
  quotes: QuoteView[];
};

function lineQuantity(quote: QuoteView): number | null {
  if (quote.lines.length !== 1) return null;
  const qty = Number.parseFloat(quote.lines[0]!.quantity.replace(/,/g, ""));
  return Number.isFinite(qty) && qty > 0 ? qty : null;
}

/** ทุกใบมีจำนวนชัด (เทียบเร็ว หรือใบเสนอราคาบรรทัดเดียว) — จัดอันดับตามราคาต่อหน่วย */
function ranksByUnitPrice(quotes: QuoteView[]): boolean {
  const priced = quotes.filter((quote) => quote.total > 0);
  return priced.length > 0 && priced.every((quote) => lineQuantity(quote) != null);
}

function compareValue(quote: QuoteView, byUnit: boolean): number {
  if (!byUnit) return quote.total;
  const qty = lineQuantity(quote);
  if (qty == null || qty <= 0) return quote.total;
  return quote.total / qty;
}

function toView(item: QueueRecord): QuoteView {
  const pricing = priceBill(draftToPricing(item.draft));
  const archiveTotal = quickCompareArchiveTotal(item.draft);
  const archiveDec = archiveTotal ? tryDec(archiveTotal.replace(/,/g, "")) : null;
  const displayTotal = archiveDec ? money(archiveDec) : pricing.calculatedTotal;
  const displayAmount = archiveDec ? displayTotal : pricing.calculatedTotal;
  return {
    id: item.id,
    docId: item.draft.docId,
    seller: item.draft.supplierName.trim() || item.fileName || "ไม่พบชื่อผู้ขาย",
    docNumber: item.draft.docNumber.trim(),
    note: item.draft.note,
    fileName: item.fileName,
    driveUrl: item.driveUrl,
    mimeType: item.mimeType,
    blob: queuePreviewBlob(item),
    lines: pricing.lines.map((line) => ({
      rowId: line.rowId,
      name: line.name,
      quantity: line.originalQuantity,
      unit: line.originalUnit,
      lineAmount: archiveDec ? formatBaht(displayAmount) : formatBaht(line.lineAmount),
      unitPrice: formatBaht(line.effectiveUnitPrice),
    })),
    total: archiveDec ? archiveDec.toNumber() : Number.parseFloat(pricing.calculatedTotal) || 0,
    totalLabel: formatBaht(displayTotal),
  };
}

const SELLER_SCROLL_MARGIN = 96;

function runAfterLayout(fn: () => void) {
  requestAnimationFrame(() => {
    requestAnimationFrame(fn);
  });
}

function docBounds(el: HTMLElement, scrollY: number) {
  const r = el.getBoundingClientRect();
  const top = r.top + scrollY;
  return { top, height: r.height, bottom: top + r.height };
}

function visibleSpan(bounds: { top: number; bottom: number }, viewTop: number, viewBottom: number) {
  const clipTop = Math.max(viewTop, bounds.top);
  const clipBottom = Math.min(viewBottom, bounds.bottom);
  return Math.max(0, clipBottom - clipTop);
}

/** After collapse, pick a scroll position that fits the most seller rows in the inset viewport. */
function bestScrollAfterSellerCollapse(
  list: HTMLElement,
  siblings: HTMLDetailsElement[],
  closed: HTMLDetailsElement,
): number | null {
  const scrollY = window.scrollY;
  const vh = window.innerHeight;
  const viewTop = scrollY + SELLER_SCROLL_MARGIN;
  const viewBottom = scrollY + vh - SELLER_SCROLL_MARGIN;
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - vh);
  const closedIndex = siblings.indexOf(closed);
  if (closedIndex < 0) return null;

  const candidates = new Set<number>([scrollY]);
  candidates.add(docBounds(list, scrollY).top - SELLER_SCROLL_MARGIN);

  for (const row of siblings) {
    const b = docBounds(row, scrollY);
    candidates.add(b.top - SELLER_SCROLL_MARGIN);
    candidates.add(b.bottom - (vh - SELLER_SCROLL_MARGIN));
  }

  const listBounds = docBounds(list, scrollY);
  let best = scrollY;
  let bestScore = -1;

  for (const raw of candidates) {
    const targetScroll = Math.max(0, Math.min(maxScroll, raw));
    const winTop = targetScroll + SELLER_SCROLL_MARGIN;
    const winBottom = targetScroll + vh - SELLER_SCROLL_MARGIN;

    let fullRows = 0;
    let visibleOther = 0;
    for (let i = 0; i < siblings.length; i++) {
      const b = docBounds(siblings[i]!, scrollY);
      const vis = visibleSpan(b, winTop, winBottom);
      if (i === closedIndex) continue;
      visibleOther += vis;
      if (b.height > 0 && vis >= b.height * 0.92) fullRows += 1;
    }

    const listVis = visibleSpan(listBounds, winTop, winBottom);
    const score = fullRows * 1_000_000 + visibleOther + listVis * 0.01;
    if (score > bestScore) {
      bestScore = score;
      best = targetScroll;
    }
  }

  if (Math.abs(best - scrollY) < 4) return null;
  return best;
}

function scrollDetailsOnToggle(event: SyntheticEvent<HTMLDetailsElement>) {
  const node = event.currentTarget;

  runAfterLayout(() => {
    if (node.open) {
      node.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    const list = node.parentElement;
    if (!list?.classList.contains("home-import-seller-list")) return;

    const siblings = [...list.querySelectorAll<HTMLDetailsElement>("details.home-import-seller")];
    const allCollapsed = siblings.length > 0 && siblings.every((row) => !row.open);

    if (allCollapsed) {
      const docs = list
        .closest(".home-import-stack-body")
        ?.querySelector<HTMLElement>(".home-import-documents");
      if (docs) {
        docs.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
    }

    const nextScroll = bestScrollAfterSellerCollapse(list, siblings, node);

    if (nextScroll == null) {
      node.scrollIntoView({ behavior: "smooth", block: "nearest" });
      return;
    }

    window.scrollTo({ top: nextScroll, behavior: "smooth" });
  });
}

function withoutZeroFraction(value: string): string {
  return value.replace(/\.0+$/, "");
}

function formatSaveVsBaseline(best: number, baseline: number): { pct: string; amount: string } | null {
  if (!(baseline > best)) return null;
  const pct = (((baseline - best) / baseline) * 100).toFixed(2).replace(/\.?0+$/, "");
  const amount = withoutZeroFraction(formatBaht(String(Math.round((baseline - best) * 100) / 100)));
  return { pct, amount };
}

type CompareBaselineChoice = { rank: number; pct: string; amount: string };

function SaveVsBaselineReadout({ rank, pct, amount }: { rank: number; pct: string; amount: string }) {
  return (
    <span className="glass-btn-label flex w-full flex-col items-center gap-0">
      <span className="num whitespace-nowrap">
        ถูกกว่า #{rank} · {pct}%
      </span>
      <span className="num">({amount})</span>
    </span>
  );
}

function RankBadge({
  place,
  of,
  savePctVsBaseline,
  saveAmountVsBaseline,
  compareBaselineRank,
  compareBaselineChoices,
  distinctRankCount,
  onCompareBaselineRank,
}: {
  place: number;
  of: number;
  savePctVsBaseline?: string | null;
  saveAmountVsBaseline?: string | null;
  compareBaselineRank?: number;
  compareBaselineChoices?: readonly CompareBaselineChoice[];
  distinctRankCount?: number;
  onCompareBaselineRank?: (rank: number) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!menuOpen) return;
    const onDoc = (event: MouseEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return;
      setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [menuOpen]);

  const multi = of > 1;
  const best = place === 1;
  const above = multi && place > 1;
  const toneClass = best ? "qc-readout--best" : above ? "qc-readout--above" : "";
  const surfaceClass = best
    ? "tone-surface tone-surface--positive"
    : above
      ? "tone-surface tone-surface--danger"
      : "";
  const compareRankStripClass = "tone-surface tone-surface--positive qc-readout--best";
  const rankReadoutShellClass =
    "qc-readout-field flex h-11 w-full rounded-2xl px-2 py-1.5 text-center text-xs leading-tight";
  const badgeClass = `${rankReadoutShellClass} items-center justify-center gap-1 whitespace-nowrap ${surfaceClass} ${toneClass || "glass-chip text-ink"}`;
  const saveReadoutClass = `${rankReadoutShellClass} flex-col items-center justify-center gap-0 ${compareRankStripClass} qc-readout--best`;
  const compareOptionClass = `home-import-compare-baseline-option glass-btn glass-btn-quiet spring qc-readout-field flex h-11 w-full shrink-0 flex-col items-center justify-center gap-0 rounded-2xl px-2 py-1.5 text-center text-xs leading-tight text-ink touch-manipulation ${compareRankStripClass}`;

  const hasSaveReadout =
    best && savePctVsBaseline && saveAmountVsBaseline && compareBaselineRank != null;
  const saveReadout = hasSaveReadout ? (
    <SaveVsBaselineReadout
      rank={compareBaselineRank}
      pct={savePctVsBaseline}
      amount={saveAmountVsBaseline}
    />
  ) : null;

  const rankLabel = `อันดับ ${place}/${of}`;

  const distinctCount = distinctRankCount ?? 0;
  const canPickBaseline =
    hasSaveReadout &&
    distinctCount >= 3 &&
    onCompareBaselineRank != null &&
    compareBaselineRank != null;
  const baselineChoices = compareBaselineChoices ?? [];
  const menuChoices = baselineChoices.filter((choice) => choice.rank !== compareBaselineRank);

  if (canPickBaseline && menuChoices.length > 0) {
    return (
      <div ref={rootRef} className={`relative w-full ${menuOpen ? "z-40" : "z-10"}`}>
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={menuOpen}
          aria-label={`เลือกอันดับเปรียบเทียบ ถูกกว่าอันดับ ${compareBaselineRank} ${savePctVsBaseline} เปอร์เซ็นต์ (${saveAmountVsBaseline})`}
          className={`home-import-save-readout-trigger glass-btn glass-btn-quiet spring w-full touch-manipulation ${saveReadoutClass} ${menuOpen ? "home-import-save-readout-trigger--open" : ""} ${focusRing}`}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {saveReadout}
        </button>
        <AnimatePresence initial={false}>
          {menuOpen ? (
            <motion.div
              role="listbox"
              aria-label="เลือกอันดับเปรียบเทียบ"
              initial={reduceMotion ? false : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={reduceMotion ? { duration: 0 } : lnwSpringLayout}
              className="home-import-compare-baseline-menu-popover absolute right-0 bottom-full left-0 z-50 mb-1.5"
            >
              <div className="home-import-compare-baseline-menu flex w-full flex-col-reverse gap-1.5">
                {menuChoices.map(({ rank, pct, amount }) => (
                    <button
                      key={rank}
                      type="button"
                      role="option"
                      aria-selected={false}
                      aria-label={`ถูกกว่าอันดับ ${rank} ${pct} เปอร์เซ็นต์ (${amount})`}
                      className={`${compareOptionClass} ${focusRing}`}
                      onClick={() => {
                        onCompareBaselineRank(rank);
                        setMenuOpen(false);
                      }}
                    >
                      <SaveVsBaselineReadout rank={rank} pct={pct} amount={amount} />
                    </button>
                ))}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <span className={saveReadout ? saveReadoutClass : badgeClass}>{saveReadout ?? rankLabel}</span>
  );
}

function QuoteLinesTable({ quote }: { quote: QuoteView }) {
  if (quote.lines.length === 0) {
    return <p className="px-4 py-3 text-sm text-muted">{quote.note || "ยังไม่มีรายการในใบนี้"}</p>;
  }
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-b border-line/45 bg-[var(--glass-fill-subtle)] px-3 py-2.5 text-sm md:px-4">
        <span className="text-muted">เลขที่ใบเสนอราคา</span>
        <span className="num text-ink">{quote.docNumber || "—"}</span>
      </div>
      <div className="lnw-scrollbar-h px-2 py-2 md:px-3 md:py-2.5">
      <table className="w-full min-w-[36rem] border-collapse text-sm [&_td]:align-top [&_th]:align-top">
        <caption className="sr-only">
          รายการ {quote.seller}
          {quote.docNumber ? ` เลขที่ใบเสนอราคา ${quote.docNumber}` : ""}
        </caption>
        <thead>
          <tr className="border-b border-line/60 text-muted">
            <th scope="col" className="num w-11 px-2 py-2.5 text-left md:px-3">
              #
            </th>
            <th scope="col" className="min-w-[14rem] px-2 py-2.5 text-left md:px-3">
              รายการ
            </th>
            <th scope="col" className="num w-[6.5rem] px-2 py-2.5 text-right md:px-3">
              จำนวน
            </th>
            <th scope="col" className="num w-[7.5rem] px-2 py-2.5 text-right md:px-3">
              ราคา/หน่วย
            </th>
            <th scope="col" className="num w-[7.5rem] px-2 py-2.5 text-right md:px-3">
              รวม
            </th>
          </tr>
        </thead>
        <tbody>
          {quote.lines.map((line, index) => (
            <tr key={`${quote.id}-line-${index}`} className="border-b border-line/35 last:border-b-0">
              <td className="num px-2 py-2.5 text-muted md:px-3">{index + 1}</td>
              <td className="px-2 py-2.5 leading-snug text-ink/90 md:px-3">{line.name}</td>
              <td className="num px-2 py-2.5 text-right text-ink md:px-3">
                {line.quantity}
                <span className="text-muted"> {line.unit}</span>
              </td>
              <td className="num px-2 py-2.5 text-right md:px-3">{line.unitPrice}</td>
              <td className="num px-2 py-2.5 text-right md:px-3">{line.lineAmount}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-line/70 bg-[var(--glass-fill-subtle)]">
            <td colSpan={3} className="px-2 py-2.5 text-muted md:px-3">
              รวมภาษีมูลค่าเพิ่ม 7%
            </td>
            <td colSpan={2} className="num px-2 py-2.5 text-right text-ink md:px-3">
              {quote.total > 0 ? withoutZeroFraction(quote.totalLabel) : "—"}
            </td>
          </tr>
        </tfoot>
      </table>
      </div>
    </>
  );
}

function stackSourceIcon(source: HomeImportStackSource) {
  return source === "quick-compare" ? UiIcons.chart : UiIcons.recordBill;
}

function ImportStackSheetUnsyncButton({
  unsyncing,
  unsyncPercent,
  disabled,
  onClick,
}: {
  unsyncing: boolean;
  unsyncPercent: number | null;
  disabled?: boolean;
  onClick: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const showWaves = unsyncing && !reduceMotion;
  const hint = unsyncing && unsyncPercent != null ? `กำลังยกเลิก… ${unsyncPercent}%` : unsyncing ? "กำลังยกเลิก…" : "ยกเลิกการบันทึกชุดนี้";
  const ariaLabel = unsyncing && unsyncPercent != null ? `กำลังยกเลิก ${unsyncPercent} เปอร์เซ็นต์` : "ยกเลิกการบันทึกชุดนี้";

  return (
    <GlassHintIconButton
      hint={hint}
      ariaLabel={ariaLabel}
      className={`import-stack-sheet-sync-btn glass-btn-danger${showWaves || unsyncing ? " overflow-visible" : ""}`}
      disabled={disabled || unsyncing}
      aria-busy={unsyncing}
      aria-valuenow={unsyncing && unsyncPercent != null ? unsyncPercent : undefined}
      aria-valuemin={unsyncing ? 0 : undefined}
      aria-valuemax={unsyncing ? 100 : undefined}
      onClick={onClick}
    >
      <span className="relative flex size-[1.125rem] items-center justify-center">
        {showWaves ? (
          <>
            <span className="sheet-sync-wave" aria-hidden />
            <span className="sheet-sync-wave sheet-sync-wave--delay" aria-hidden />
          </>
        ) : null}
        <motion.span
          className="relative z-[1] inline-flex"
          animate={reduceMotion ? false : { scale: unsyncing ? 1.06 : 1 }}
          transition={lnwSpringLayout}
        >
          <LucideGlyph icon={CloudOff} size={17} className="text-[var(--color-destructive)]" />
        </motion.span>
        {unsyncing && unsyncPercent != null ? (
          <span className="num pointer-events-none absolute top-full left-1/2 z-[1] mt-0.5 -translate-x-1/2 text-[11px] leading-none tracking-tight text-[var(--color-destructive)] tabular-nums">
            {unsyncPercent}%
          </span>
        ) : null}
      </span>
    </GlassHintIconButton>
  );
}

function ImportStackSheetSyncButton({
  syncing,
  sheetSaved,
  syncPercent,
  onClick,
}: {
  syncing: boolean;
  sheetSaved: boolean;
  syncPercent: number | null;
  onClick: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const hint =
    syncing && syncPercent != null
      ? `กำลังบันทึก… ${syncPercent}%`
      : syncing
        ? "กำลังบันทึก…"
        : sheetSaved
          ? "บันทึกแล้ว"
          : "บันทึก";
  const ariaLabel =
    syncing && syncPercent != null ? `กำลังบันทึก ${syncPercent} เปอร์เซ็นต์` : hint;
  const showWaves = syncing && !reduceMotion;
  const iconTone = syncing
    ? "text-[var(--emerald-ink-sync)]"
    : sheetSaved
      ? "text-[var(--ok)]"
      : "text-ink";
  const percentTone = syncing ? "text-[var(--emerald-ink-sync)]" : "text-[var(--emerald-ink)]";

  return (
    <GlassHintIconButton
      hint={hint}
      ariaLabel={ariaLabel}
      disabled={syncing || sheetSaved}
      aria-busy={syncing}
      aria-valuenow={syncing && syncPercent != null ? syncPercent : undefined}
      aria-valuemin={syncing ? 0 : undefined}
      aria-valuemax={syncing ? 100 : undefined}
      className={`import-stack-sheet-sync-btn ${showWaves || sheetSaved || syncing ? "overflow-visible" : ""}${
        sheetSaved ? " glass-btn-sync-done" : ""
      }`}
      onClick={onClick}
    >
      <span className="relative flex size-[1.125rem] items-center justify-center">
        {showWaves ? (
          <>
            <span className="sheet-sync-wave" aria-hidden />
            <span className="sheet-sync-wave sheet-sync-wave--delay" aria-hidden />
          </>
        ) : null}
        <motion.span
          className="relative z-[1] inline-flex"
          animate={reduceMotion ? false : { scale: sheetSaved ? 1.14 : syncing ? 1.06 : 1 }}
          transition={lnwSpringLayout}
        >
          <LucideGlyph
            icon={sheetSaved ? UiIcons.syncSaved : UiIcons.sync}
            size={17}
            className={iconTone}
          />
        </motion.span>
        {syncing && syncPercent != null ? (
          <span
            className={`num pointer-events-none absolute top-full left-1/2 z-[1] mt-0.5 -translate-x-1/2 text-[11px] leading-none tracking-tight tabular-nums ${percentTone}`}
          >
            {syncPercent}%
          </span>
        ) : null}
      </span>
    </GlassHintIconButton>
  );
}

export function HomeImportStack({
  queueIds,
  groupName,
  source = "upload",
  initialExpanded = false,
  onGroupNameChange,
  onDismiss,
  onAppendQueueIds,
  onOpenQuickCompare,
  onRemoveQueueId,
}: {
  queueIds: string[];
  groupName: string;
  source?: HomeImportStackSource;
  /** Open panel on first mount (new upload / new promote); restored session stacks stay collapsed */
  initialExpanded?: boolean;
  onGroupNameChange: (name: string) => void;
  onDismiss: () => void;
  onAppendQueueIds?: (ids: string[]) => void;
  onOpenQuickCompare?: () => void;
  onRemoveQueueId?: (id: string) => void | Promise<void>;
}) {
  const app = useApp();
  const addFileRef = useRef<HTMLInputElement>(null);
  const [addingFiles, setAddingFiles] = useState(false);
  const [quotes, setQuotes] = useState<QuoteView[]>([]);
  const [expanded, setExpanded] = useState(initialExpanded);
  const [confirmDismiss, setConfirmDismiss] = useState(false);
  const [unsyncing, setUnsyncing] = useState(false);
  const [unsyncPercent, setUnsyncPercent] = useState<number | null>(null);
  const [confirmUnsync, setConfirmUnsync] = useState(false);
  const [confirmSave, setConfirmSave] = useState(false);
  const [sameFileOpen, setSameFileOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [pickSheets, setPickSheets] = useState<LinkedSheet[] | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [syncPercent, setSyncPercent] = useState<number | null>(null);
  const [sheetDocIds, setSheetDocIds] = useState<Set<string> | null>(null);
  const [purchasedDocIds, setPurchasedDocIds] = useState<Set<string>>(new Set());
  const [purchasedItemIdsByDoc, setPurchasedItemIdsByDoc] = useState<Record<string, string[]>>({});
  const [purchaseTarget, setPurchaseTarget] = useState<QuoteView | null>(null);
  const [purchaseSelectedIds, setPurchaseSelectedIds] = useState<string[]>([]);
  const [purchaseDate, setPurchaseDate] = useState(todayDisplayDate);
  const [purchasing, setPurchasing] = useState(false);
  const syncedAtRef = useRef<Map<string, number>>(new Map());
  const savingRef = useRef(false);
  const [syncNote, setSyncNote] = useState("");
  const prevQueueLen = useRef(queueIds.length);
  const reduceMotion = useReducedMotion();
  const stackPanelId = "home-import-stack-panel";
  const groupNameInputRef = useRef<HTMLInputElement>(null);
  const [groupNameDraft, setGroupNameDraft] = useState(groupName);
  const [groupNameEditing, setGroupNameEditing] = useState(false);
  const [compareBaselineRank, setCompareBaselineRank] = useState(2);

  useEffect(() => {
    setGroupNameDraft(groupName);
  }, [groupName]);

  function commitGroupName() {
    const trimmed = groupNameDraft.trim();
    setGroupNameDraft(trimmed);
    if (trimmed !== groupName) onGroupNameChange(trimmed);
  }

  useEffect(() => {
    if (queueIds.length > prevQueueLen.current) setExpanded(true);
    prevQueueLen.current = queueIds.length;
  }, [queueIds.length]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const next: QuoteView[] = [];
      for (const id of queueIds) {
        const item = await getQueueItem(id);
        if (item) next.push(toView(item));
      }
      if (!cancelled) setQuotes(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [queueIds, app.items]);

  const byUnit = useMemo(() => ranksByUnitPrice(quotes), [quotes]);

  const { ranks, distinctRankCount, compareBaselineChoices } = useMemo(() => {
    const ranked = quotes
      .filter((quote) => quote.total > 0)
      .map((quote) => compareValue(quote, byUnit))
      .sort((a, b) => a - b);
    const distinctTotals = [...new Set(ranked)].sort((a, b) => a - b);
    const bestTotal = distinctTotals[0];
    const baselineTotal = distinctTotals[compareBaselineRank - 1];
    const save =
      bestTotal != null && baselineTotal != null ? formatSaveVsBaseline(bestTotal, baselineTotal) : null;
    const choices: CompareBaselineChoice[] = [];
    if (bestTotal != null && distinctTotals.length >= 2) {
      for (let rank = 2; rank <= distinctTotals.length; rank++) {
        const baseline = distinctTotals[rank - 1];
        if (baseline == null) continue;
        const vs = formatSaveVsBaseline(bestTotal, baseline);
        if (vs) choices.push({ rank, pct: vs.pct, amount: vs.amount });
      }
    }
    const rankMap = new Map(
      quotes.map((quote) => {
        if (quote.total <= 0) return [quote.id, null] as const;
        const value = compareValue(quote, byUnit);
        const place = ranked.findIndex((total) => total === value) + 1;
        const isBest = place === 1 && value === bestTotal;
        return [
          quote.id,
          {
            place,
            of: ranked.length,
            savePctVsBaseline: isBest ? save?.pct ?? null : null,
            saveAmountVsBaseline: isBest ? save?.amount ?? null : null,
          },
        ] as const;
      }),
    );
    return { ranks: rankMap, distinctRankCount: distinctTotals.length, compareBaselineChoices: choices };
  }, [quotes, compareBaselineRank, byUnit]);

  useEffect(() => {
    setCompareBaselineRank((current) => {
      if (distinctRankCount < 2) return 2;
      if (current < 2) return 2;
      return current > distinctRankCount ? distinctRankCount : current;
    });
  }, [distinctRankCount]);

  const quotesByPrice = useMemo(
    () =>
      [...quotes].sort((left, right) => {
        const leftPriced = left.total > 0;
        const rightPriced = right.total > 0;
        if (leftPriced !== rightPriced) return leftPriced ? -1 : 1;
        const leftValue = compareValue(left, byUnit);
        const rightValue = compareValue(right, byUnit);
        if (leftPriced && rightPriced && leftValue !== rightValue) return leftValue - rightValue;
        return left.seller.localeCompare(right.seller, "th");
      }),
    [quotes, byUnit],
  );

  const sellerGroups = useMemo((): SellerGroup[] => {
    const order: string[] = [];
    const map = new Map<string, QuoteView[]>();
    for (const quote of quotes) {
      const list = map.get(quote.seller);
      if (list) list.push(quote);
      else {
        map.set(quote.seller, [quote]);
        order.push(quote.seller);
      }
    }
    return order.map((seller) => ({ seller, quotes: map.get(seller) ?? [] }));
  }, [quotes]);

  const lineCount = useMemo(() => quotes.reduce((sum, quote) => sum + quote.lines.length, 0), [quotes]);

  const refreshSheetPresence = useCallback(async (force = false) => {
    if (!app.signedIn || !app.spreadsheetId) {
      setSheetDocIds(null);
      return;
    }
    const remote = await fetchSheetDocIds(app.spreadsheetId, force);
    const now = Date.now();
    setSheetDocIds((prev) => {
      if (remote === null) return prev;
      const next = new Set(remote);
      for (const [docId, at] of syncedAtRef.current) {
        if (now - at < SHEET_PRESENCE_GRACE_MS) next.add(docId);
        else if (!remote.has(docId)) syncedAtRef.current.delete(docId);
      }
      return next;
    });
  }, [app.signedIn, app.spreadsheetId]);

  const refreshPurchasedPresence = useCallback(async (force = false) => {
    if (!app.signedIn || !app.spreadsheetId) {
      setPurchasedDocIds(new Set());
      setPurchasedItemIdsByDoc({});
      return;
    }
    const remote = await fetchPurchasePresence(app.spreadsheetId, force);
    if (!remote) return;
    setPurchasedDocIds(new Set(remote.purchasedSourceDocIds));
    setPurchasedItemIdsByDoc(remote.purchasedItemIdsByDoc);
  }, [app.signedIn, app.spreadsheetId]);

  useEffect(() => {
    if (source !== "upload" || syncing) return;
    void refreshSheetPresence();
  }, [refreshSheetPresence, syncing, queueIds.length, source]);

  useEffect(() => {
    if (source !== "upload" || sheetDocIds === null || syncing || !app.signedIn) return;
    let cancelled = false;
    void (async () => {
      let changed = false;
      for (const id of queueIds) {
        const item = await getQueueItem(id);
        if (!item || item.status !== "synced") continue;
        if (sheetDocIds.has(item.draft.docId)) continue;
        const syncedAt = syncedAtRef.current.get(item.draft.docId);
        if (syncedAt != null && Date.now() - syncedAt < SHEET_PRESENCE_GRACE_MS) continue;
        if (cancelled) return;
        await putQueueItem({
          ...item,
          status: "queued",
          error: undefined,
          updatedAt: new Date().toISOString(),
        });
        changed = true;
      }
      if (!cancelled && changed) await app.refreshQueue();
    })();
    return () => {
      cancelled = true;
    };
  }, [app, queueIds, sheetDocIds, syncing, source]);

  const onSheetByQueueId = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const id of queueIds) {
      const item = app.items.find((row) => row.id === id);
      if (!item) {
        map.set(id, false);
        continue;
      }
      map.set(
        id,
        sheetDocIds === null ? item.status === "synced" : sheetDocIds.has(item.draft.docId),
      );
    }
    return map;
  }, [app.items, queueIds, sheetDocIds]);

  const sheetSaved = useMemo(() => {
    if (quotes.length === 0) return false;
    return quotes.every((quote) => onSheetByQueueId.get(quote.id) === true);
  }, [onSheetByQueueId, quotes]);

  useEffect(() => {
    if (source !== "upload" || purchasing) return;
    void refreshPurchasedPresence();
  }, [refreshPurchasedPresence, purchasing, queueIds.length, source, sheetSaved]);

  function purchasedItemsFor(docId: string): Set<string> {
    return new Set(purchasedItemIdsByDoc[docId] ?? []);
  }

  function quotePurchaseState(quote: QuoteView): "none" | "partial" | "full" {
    if (purchasedDocIds.has(quote.docId)) return "full";
    const bought = purchasedItemsFor(quote.docId);
    if (bought.size === 0) return "none";
    const lineIds = quote.lines.map((line) => line.rowId).filter(Boolean);
    if (lineIds.length > 0 && lineIds.every((id) => bought.has(id))) return "full";
    return "partial";
  }

  function openPurchaseConfirm(quote: QuoteView) {
    if (!app.signedIn) {
      setSyncNote("ล็อกอินก่อนบันทึกการซื้อ");
      return;
    }
    if (!app.spreadsheetId) {
      setSyncNote("เชื่อมชีตก่อนบันทึกการซื้อ");
      return;
    }
    if (onSheetByQueueId.get(quote.id) !== true) {
      setSyncNote("บันทึกใบลงชีตก่อนตกลงซื้อ");
      return;
    }
    if (quotePurchaseState(quote) === "full") {
      setSyncNote("ใบนี้บันทึกการซื้อครบแล้ว");
      return;
    }
    const bought = purchasedItemsFor(quote.docId);
    const available = quote.lines.map((line) => line.rowId).filter((id) => id && !bought.has(id));
    setPurchaseDate(todayDisplayDate());
    setPurchaseSelectedIds(available);
    setPurchaseTarget(quote);
  }

  function togglePurchaseLine(rowId: string, checked: boolean) {
    setPurchaseSelectedIds((prev) => {
      if (checked) return prev.includes(rowId) ? prev : [...prev, rowId];
      return prev.filter((id) => id !== rowId);
    });
  }

  async function confirmPurchase() {
    if (!purchaseTarget || !app.spreadsheetId || purchasing) return;
    if (purchaseSelectedIds.length === 0) {
      setSyncNote("เลือกรายการที่จะซื้ออย่างน้อยหนึ่งรายการ");
      return;
    }
    const seller = purchaseTarget.seller;
    const purchasedAt = normalizeFlexibleDate(purchaseDate);
    if (!purchasedAt) {
      setSyncNote("ใส่วันที่ซื้อเป็น วว-ดด-ปปปป");
      return;
    }
    const allIds = purchaseTarget.lines.map((line) => line.rowId).filter(Boolean);
    const buyingAll = allIds.length > 0 && allIds.every((id) => purchaseSelectedIds.includes(id));
    setPurchasing(true);
    try {
      const response = await fetch("/api/sheets/purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spreadsheetId: app.spreadsheetId,
          docId: purchaseTarget.docId,
          purchasedAt,
          itemRowIds: buyingAll && quotePurchaseState(purchaseTarget) === "none" ? undefined : purchaseSelectedIds,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        unchanged?: boolean;
        duplicate?: boolean;
        scope?: string;
        lineCount?: number;
      };
      if (!response.ok) {
        setSyncNote(data.error ?? "บันทึกการซื้อไม่สำเร็จ");
        return;
      }
      setPurchaseTarget(null);
      await refreshPurchasedPresence(true);
      if (data.unchanged || data.duplicate) {
        setSyncNote("รายการที่เลือกบันทึกการซื้อไว้แล้ว");
        return;
      }
      setSyncNote(
        data.scope === "selected_lines"
          ? `บันทึกการซื้อ ${data.lineCount ?? purchaseSelectedIds.length} รายการ · ${seller}`
          : `บันทึกการซื้อทั้งใบแล้ว · ${seller}`,
      );
    } finally {
      setPurchasing(false);
    }
  }

  async function requestSheetSync() {
    if (savingRef.current || sheetSaved) return;
    if (!app.online) {
      setSyncNote("ออฟไลน์ บันทึกเมื่อเชื่อมต่อได้");
      return;
    }
    if (!app.signedIn) {
      setSyncNote("ล็อกอินก่อนบันทึก");
      return;
    }
    const known = sheetsForAccount(app.accountId, app.spreadsheetId);
    if (known.length === 1) {
      const only = known[0]!;
      app.setSpreadsheetId(only.id);
      void saveToSheet(only.id);
      return;
    }
    if (known.length > 1) {
      setPickSheets(known);
      return;
    }
    setCreateName(suggestedSheetTitle([]));
    setCreateOpen(true);
  }

  async function createThenSync() {
    const title = createName.trim();
    if (!title) return;
    setCreateOpen(false);
    setSyncing(true);
    try {
      const response = await fetch("/api/sheets/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, titles: [] }),
      });
      const data = (await response.json()) as { error?: string; spreadsheetId?: string; title?: string };
      if (!response.ok || !data.spreadsheetId) {
        setSyncNote(data.error ?? "สร้างชีตไม่สำเร็จ");
        return;
      }
      const createdTitle = data.title?.trim() || title;
      rememberSheet(app.accountId, { id: data.spreadsheetId, title: createdTitle });
      app.setSpreadsheetId(data.spreadsheetId);
      await saveToSheet(data.spreadsheetId);
    } finally {
      if (!savingRef.current) setSyncing(false);
    }
  }

  async function saveToSheet(spreadsheetId: string) {
    if (savingRef.current || sheetSaved || !spreadsheetId) return;
    if (!app.online) {
      setSyncNote("ออฟไลน์ บันทึกเมื่อเชื่อมต่อได้");
      return;
    }
    if (!app.signedIn) {
      setSyncNote("ล็อกอินก่อนบันทึก");
      return;
    }
    setSyncing(true);
    savingRef.current = true;
    setSyncPercent(0);
    setSyncNote("");
    let ok = 0;
    let failed = 0;
    let unchanged = 0;
    let lastError = "";
    let processed = 0;
    try {
      const pending: QueueRecord[] = [];
      for (const id of queueIds) {
        const item = await getQueueItem(id);
        if (!item) continue;
        if (onSheetByQueueId.get(id) === true) continue;
        pending.push(item);
      }
      const total = pending.length;
      const bump = () => setSyncPercent(total > 0 ? Math.min(100, Math.round((processed / total) * 100)) : 100);
      if (total === 0) {
        setSyncNote("บันทึกครบแล้ว");
        return;
      }
      let driveFailed = 0;
      for (let index = 0; index < pending.length; index += SHEETS_SYNC_CHUNK) {
        const chunk = pending.slice(index, index + SHEETS_SYNC_CHUNK);
        const response = await fetch("/api/sheets/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ spreadsheetId, drafts: chunk.map((item) => item.draft) }),
        });
        const data = (await response.json().catch(() => ({}))) as {
          error?: string;
          results?: { docId: string; ok: boolean; unchanged?: boolean; error?: string }[];
        };
        const byDoc = new Map((data.results ?? []).map((result) => [result.docId, result]));
        for (const item of chunk) {
          const result = byDoc.get(item.draft.docId);
          const succeeded = response.ok && result?.ok === true;
          const sameData = succeeded && result?.unchanged === true;
          const error = result?.error ?? data.error;
          if (succeeded && !sameData && !item.driveFileId) {
            const file = item.blob ?? item.previewBlob;
            if (file) {
              const body = new FormData();
              body.set("file", file, item.fileName || "upload");
              const uploaded = await fetch("/api/drive/upload", { method: "POST", body });
              const saved = (await uploaded.json().catch(() => ({}))) as { id?: string; url?: string };
              if (!uploaded.ok || !saved.id || !saved.url) driveFailed += 1;
              else {
                item.driveFileId = saved.id;
                item.driveUrl = saved.url;
              }
            }
          }
          await putQueueItem({
            ...item,
            status: sameData ? item.status : succeeded ? "synced" : "failed",
            blob: item.blob,
            previewBlob: item.previewBlob ?? item.blob,
            error,
            updatedAt: new Date().toISOString(),
          });
          if (sameData) {
            unchanged += 1;
          } else if (succeeded) {
            ok += 1;
            syncedAtRef.current.set(item.draft.docId, Date.now());
            setSheetDocIds((prev) => {
              const next = new Set(prev ?? []);
              next.add(item.draft.docId);
              return next;
            });
          } else {
            failed += 1;
            if (error) lastError = error;
          }
          processed += 1;
          bump();
        }
      }
      await app.refreshQueue();
      await refreshSheetPresence(true);
      if (unchanged > 0) setSameFileOpen(true);
      const summary =
        failed === 0
          ? `บันทึกลงชีตแล้ว ${ok} ใบ`
          : `บันทึกได้ ${ok} ใบ · ไม่สำเร็จ ${failed} ใบ`;
      const driveNote = driveFailed > 0 ? ` · ไฟล์ลง Drive ไม่สำเร็จ ${driveFailed} ไฟล์` : "";
      if (ok > 0 || failed > 0) {
        setSyncNote(lastError && failed > 0 ? `${summary}${driveNote} — ${lastError}` : `${summary}${driveNote}`);
      }
    } finally {
      savingRef.current = false;
      setSyncing(false);
      setSyncPercent(null);
    }
  }

  async function unsyncQuotesFromSheet(ids: string[]) {
    if (unsyncing || !app.signedIn || !app.spreadsheetId) return;
    const docIds: string[] = [];
    for (const id of ids) {
      const item = await getQueueItem(id);
      if (!item || item.status !== "synced") continue;
      docIds.push(item.draft.docId);
    }
    if (docIds.length === 0) {
      setSyncNote("ใบนี้ยังไม่อยู่ในชีต");
      return;
    }
    setUnsyncing(true);
    setUnsyncPercent(0);
    try {
      const response = await fetch("/api/sheets/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spreadsheetId: app.spreadsheetId, docIds }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; removed?: number };
      if (!response.ok || !data.removed) {
        setSyncNote(data.error ?? "ยกเลิกการบันทึกไม่สำเร็จ");
        return;
      }
      const removedIds = new Set(docIds);
      let processed = 0;
      for (const id of ids) {
        const item = await getQueueItem(id);
        if (!item || !removedIds.has(item.draft.docId)) continue;
        syncedAtRef.current.delete(item.draft.docId);
        await putQueueItem({
          ...item,
          status: "queued",
          error: undefined,
          updatedAt: new Date().toISOString(),
        });
        processed += 1;
        setUnsyncPercent(Math.min(100, Math.round((processed / docIds.length) * 100)));
      }
      setSheetDocIds((prev) => {
        if (!prev) return prev;
        const next = new Set(prev);
        for (const docId of docIds) next.delete(docId);
        return next;
      });
      await app.refreshQueue();
      await refreshSheetPresence(true);
      setSyncNote(`นำข้อมูลออกจากชีตแล้ว ${data.removed ?? docIds.length} ใบ`);
    } finally {
      setUnsyncing(false);
      setUnsyncPercent(null);
    }
  }

  if (queueIds.length === 0) return null;

  async function removeQuote(id: string) {
    if (!onRemoveQueueId) return;
    await deleteQueueItem(id);
    await app.refreshQueue();
    await onRemoveQueueId(id);
  }

  async function appendFiles(files: File[]) {
    if (files.length === 0 || !onAppendQueueIds) return;
    setAddingFiles(true);
    try {
      const batch = await ingestCaptureFiles(files, {
        accountId: app.accountId,
        online: app.online,
        consent: app.consent,
      });
      if (batch.ids.length > 0) {
        await app.refreshQueue();
        onAppendQueueIds(batch.ids);
      }
      if (batch.errors.length > 0 || batch.ids.length === 0) {
        const notice = captureBatchMessage(batch);
        if (notice) setSyncNote(notice);
      }
    } finally {
      setAddingFiles(false);
      if (addFileRef.current) addFileRef.current.value = "";
    }
  }

  const stackToolbar = (
    <div className="flex shrink-0 items-center gap-1">
      {source === "upload" ? (
        <GlassHintIconButton
          hint="เพิ่มไฟล์ในกลุ่มนี้"
          ariaLabel="เพิ่มไฟล์ในกลุ่มนี้"
          disabled={addingFiles}
          onClick={() => addFileRef.current?.click()}
        >
          <LucideGlyph icon={UiIcons.plus} size={17} />
        </GlassHintIconButton>
      ) : (
        <GlassHintIconButton
          hint="เพิ่มรายการเทียบ"
          ariaLabel="เพิ่มรายการเทียบ"
          onClick={() => onOpenQuickCompare?.()}
        >
          <LucideGlyph icon={UiIcons.plus} size={17} />
        </GlassHintIconButton>
      )}
      {source === "upload" ? (
        <ImportStackSheetSyncButton
          syncing={syncing}
          sheetSaved={sheetSaved}
          syncPercent={syncPercent}
          onClick={() => setConfirmSave(true)}
        />
      ) : null}
      {source === "upload" && (sheetSaved || unsyncing) ? (
        <ImportStackSheetUnsyncButton
          unsyncing={unsyncing}
          unsyncPercent={unsyncPercent}
          disabled={syncing}
          onClick={() => setConfirmUnsync(true)}
        />
      ) : null}
      <GlassHintIconButton
        hint={
          source === "upload" && sheetSaved ? "นำกลุ่มออกจากหน้าหลัก" : "ลบรายการนำเข้า"
        }
        ariaLabel={
          source === "upload" && sheetSaved ? "นำกลุ่มออกจากหน้าหลัก" : "ลบรายการนำเข้า"
        }
        className="glass-btn-danger"
        onClick={() => setConfirmDismiss(true)}
      >
        <LucideGlyph icon={Trash2} size={17} className="text-[var(--color-destructive)]" />
      </GlassHintIconButton>
      {expanded ? (
        <GlassHintIconButton hint="หุบแผง" ariaLabel="หุบแผง" onClick={() => setExpanded(false)}>
          <LucideGlyph icon={Minus} size={17} />
        </GlassHintIconButton>
      ) : (
        <GlassHintIconButton hint="แสดงแผง" ariaLabel="แสดงแผง" onClick={() => setExpanded(true)}>
          <LucideGlyph icon={ChevronDown} size={20} />
        </GlassHintIconButton>
      )}
    </div>
  );

  return (
    <>
    {source === "upload" ? (
      <input
        ref={addFileRef}
        className="sr-only"
        type="file"
        multiple
        accept={`image/*,${ANYDOC_ACCEPT}`}
        onChange={(event) => {
          const files = selectedFiles(event.target.files);
          if (files.length > 0) void appendFiles(files);
        }}
      />
    ) : null}
    <BentoTile
      span="bento-span-6"
      className={`home-import-stack p-3 md:p-4${expanded ? "" : " home-import-stack--collapsed"}`}
    >
      <div
        className={
          expanded
            ? "relative -mx-3 -mt-3 px-3 pt-3 md:-mx-4 md:-mt-4 md:px-4 md:pt-4"
            : "relative -m-3 min-h-[calc(2.75rem+1.5rem)] cursor-pointer p-3 md:-m-4 md:min-h-[calc(2.75rem+2rem)] md:p-4"
        }
        onClick={(event) => {
          if (expanded) return;
          const target = event.target as HTMLElement;
          if (target.closest("[data-stack-toolbar] button, .lnw-editable-group-name-wrap")) return;
          setExpanded(true);
        }}
      >
        {expanded ? (
          <button
            type="button"
            className={`absolute inset-x-0 top-0 z-[1] h-[calc(2.75rem+1.5rem)] touch-manipulation rounded-3xl rounded-b-none md:h-[calc(2.75rem+2rem)] ${focusRing}`}
            aria-expanded={expanded}
            aria-controls={stackPanelId}
            onClick={() => setExpanded(false)}
          >
            <span className="sr-only">หุบแผงนำเข้า</span>
          </button>
        ) : (
          <span className="sr-only">แผงนำเข้า แตะเพื่อขยาย</span>
        )}
        <div className="pointer-events-none relative flex min-h-11 items-center justify-between gap-2 rounded-2xl">
          <div className="pointer-events-none relative z-10 flex min-h-11 min-w-0 flex-1 items-center">
            <div className="home-import-group-heading flex max-w-full items-center gap-1.5 sm:gap-2">
              <LucideGlyph
                icon={stackSourceIcon(source)}
                size={18}
                className="pointer-events-none shrink-0 text-muted"
              />
              <EditableGroupNameInput
                ref={groupNameInputRef}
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
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => event.stopPropagation()}
                placeholder="ตั้งชื่อ"
                title="ตั้งชื่อกลุ่ม"
                aria-label="ชื่อกลุ่มใบเสนอราคา"
                wrapperClassName="relative z-20 pointer-events-auto"
                className={editableGroupNameFieldClass(groupNameEditing)}
              />
              <span className="glass-chip home-import-seller-count pointer-events-none shrink-0 rounded-2xl text-ink whitespace-nowrap">
                <span className="num">{sellerGroups.length}</span>
                <span>ซัพพลายเออร์</span>
              </span>
            </div>
          </div>
          <div
            data-stack-toolbar
            className="relative z-20 flex shrink-0 items-center gap-1 pointer-events-none [&_button]:pointer-events-auto"
          >
            {stackToolbar}
          </div>
        </div>

      <AnimatePresence initial={false}>
        {expanded ? (
          <motion.div
            id={stackPanelId}
            key="home-import-stack-panel"
            initial={reduceMotion ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={reduceMotion ? { duration: 0 } : lnwSpringLayout}
            className="overflow-hidden"
          >
      <div className="space-y-4 pt-4">
      <div className="home-import-stack-body overflow-hidden rounded-2xl">
        {source === "quick-compare" ? (
          <div className="home-import-documents lnw-scrollbar-h flex flex-nowrap items-stretch gap-4 scroll-mt-24 p-3 pb-4 md:p-4 md:pb-5">
            {quotesByPrice.map((quote) => {
              const rank = ranks.get(quote.id) ?? null;
              return (
                <div
                  key={quote.id}
                  className="home-import-qc-option flex w-[9.5rem] shrink-0 flex-col items-center text-center sm:w-[10.25rem]"
                >
                  <p className="home-import-qc-seller flex min-h-[4rem] w-full flex-1 items-center justify-center rounded-xl border border-line/50 bg-[var(--glass-fill-strong)] px-2 text-lg leading-snug text-ink sm:min-h-[4.5rem] sm:text-xl">
                    {quote.seller}
                  </p>
                  <p className="num mt-2 w-full text-center text-sm tracking-tight">
                    {quote.total > 0 ? withoutZeroFraction(quote.totalLabel) : "—"}
                  </p>
                  <div className="relative mt-auto min-h-11 w-full overflow-visible pt-2">
                    {rank ? (
                      <RankBadge
                        place={rank.place}
                        of={rank.of}
                        savePctVsBaseline={rank.savePctVsBaseline}
                        saveAmountVsBaseline={rank.saveAmountVsBaseline}
                        compareBaselineRank={compareBaselineRank}
                        compareBaselineChoices={compareBaselineChoices}
                        distinctRankCount={distinctRankCount}
                        onCompareBaselineRank={setCompareBaselineRank}
                      />
                    ) : quote.total <= 0 ? (
                      <span className="text-xs text-muted">ยังไม่มียอด</span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
        <div className="home-import-documents lnw-scrollbar-h scroll-mt-24 p-3 pb-4 md:p-4 md:pb-5">
          <div className="flex flex-nowrap items-stretch gap-4">
            {quotesByPrice.map((quote) => {
              const rank = ranks.get(quote.id) ?? null;
              return (
                <div key={quote.id} className="flex w-[9.5rem] shrink-0 flex-col sm:w-[10.25rem]">
                  <ImportQuoteDocumentPreview
                    blob={quote.blob}
                    mimeType={quote.mimeType}
                    fileName={quote.fileName}
                    cacheKey={quote.id}
                    className="aspect-[3/4] min-h-[11.5rem] w-full"
                    sheetSynced={onSheetByQueueId.get(quote.id) === true}
                    onUnsync={
                      onSheetByQueueId.get(quote.id) === true
                        ? () => void unsyncQuotesFromSheet([quote.id])
                        : undefined
                    }
                    onRemove={() => void removeQuote(quote.id)}
                  />
                  <div className="mt-2 flex min-h-[7.75rem] flex-1 flex-col gap-1.5">
                    <p className="line-clamp-2 min-h-[2.75rem] text-sm leading-snug">{quote.seller}</p>
                    <p className="num w-full text-center text-sm tracking-tight">
                      {quote.total > 0 ? withoutZeroFraction(quote.totalLabel) : "—"}
                    </p>
                    <div className="relative mt-auto min-h-11 w-full overflow-visible">
                      {rank ? (
                        <RankBadge
                          place={rank.place}
                          of={rank.of}
                          savePctVsBaseline={rank.savePctVsBaseline}
                          saveAmountVsBaseline={rank.saveAmountVsBaseline}
                          compareBaselineRank={compareBaselineRank}
                          compareBaselineChoices={compareBaselineChoices}
                          distinctRankCount={distinctRankCount}
                          onCompareBaselineRank={setCompareBaselineRank}
                        />
                      ) : quote.total <= 0 ? (
                        <span className="text-xs text-muted">ยังไม่มียอด</span>
                      ) : (
                        <span className="inline-block h-11 w-full" aria-hidden />
                      )}
                    </div>
                    {onSheetByQueueId.get(quote.id) === true ? (
                      <Button
                        type="button"
                        variant={quotePurchaseState(quote) === "full" ? "quiet" : "primary"}
                        className="mt-1 min-h-10 w-full px-2 text-xs"
                        disabled={purchasing || quotePurchaseState(quote) === "full"}
                        onClick={() => openPurchaseConfirm(quote)}
                      >
                        {quotePurchaseState(quote) === "full"
                          ? "ซื้อแล้ว"
                          : quotePurchaseState(quote) === "partial"
                            ? "ซื้อรายการที่เหลือ"
                            : "ตกลงซื้อ"}
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        )}
        {source === "upload" ? (
          <div className="home-import-seller-list mt-4 flex scroll-mt-24 flex-col gap-3 px-3 pb-1 md:px-4 md:pb-2">
            {sellerGroups.map((group, index) => {
              const uploadedNames = group.quotes
                .map((quote) => quote.fileName.trim())
                .filter((name) => name.length > 0);
              return (
              <details
                key={group.seller}
                className="home-import-seller overflow-hidden rounded-2xl open:[&_summary]:border-b open:[&_summary]:border-line/50 open:[&_summary]:bg-white/40 open:[&_summary_.import-lines-chevron]:rotate-180"
                id={index === 0 ? "home-import-lines" : undefined}
                onToggle={scrollDetailsOnToggle}
              >
                <summary
                  className={`flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3 py-3 text-sm marker:content-none md:px-4 ${focusRing}`}
                >
                  <span className="flex min-w-0 items-center gap-2 text-base text-ink">
                    <LucideGlyph
                      icon={ChevronDown}
                      size={20}
                      className="import-lines-chevron shrink-0 transition-transform"
                    />
                    <span className="min-w-0 truncate">
                      {group.seller}
                      {uploadedNames.length > 0 ? (
                        <span className="text-xs text-muted/75">
                          {" ("}
                          {uploadedNames.join(", ")}
                          {")"}
                        </span>
                      ) : null}
                    </span>
                  </span>
                  <span className="glass-chip home-import-seller-count pointer-events-none shrink-0 rounded-2xl text-muted whitespace-nowrap">
                    <span className="num">{group.quotes.length}</span>
                    <span>ใบ</span>
                    <span aria-hidden>·</span>
                    <span className="num">{group.quotes.reduce((n, q) => n + q.lines.length, 0)}</span>
                    <span>รายการ</span>
                  </span>
                </summary>
                <div className="flex flex-col gap-3 border-t border-line/50 bg-canvas/50 p-3 md:gap-4 md:p-4">
                  {group.quotes.map((quote) => (
                    <div
                      key={quote.id}
                      className="home-import-quote-sheet overflow-hidden rounded-xl border border-line/50 bg-white/55 shadow-[0_4px_14px_rgba(58,82,120,0.05)]"
                    >
                      {quote.driveUrl ? (
                        <a
                          href={quote.driveUrl}
                          target="_blank"
                          rel="noreferrer"
                          className={`inline-flex min-h-11 items-center px-3 text-xs text-muted underline-offset-2 hover:underline ${focusRing}`}
                        >
                          ไฟล์ต้นฉบับใน Drive
                        </a>
                      ) : null}
                      <QuoteLinesTable quote={quote} />
                    </div>
                  ))}
                </div>
              </details>
            );
            })}
          </div>
        ) : null}
      </div>
      {source === "upload" && lineCount === 0 && quotes.length > 0 ? (
        <p className="text-sm text-muted">ยังอ่านรายการไม่ได้ ขยายตัวอย่างหรือกรอกในคิว</p>
      ) : null}
      </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
      </div>
    </BentoTile>

    <SheetCreateDialog
      open={createOpen}
      name={createName}
      onName={setCreateName}
      onDismiss={() => setCreateOpen(false)}
      onConfirm={() => void createThenSync()}
    />

    <DismissibleOverlay
      open={purchaseTarget != null}
      onDismiss={() => {
        if (!purchasing) setPurchaseTarget(null);
      }}
      contentClassName="mx-auto w-full max-w-[min(28rem,calc(100%-0.5rem))]"
    >
      <div role="dialog" aria-modal="true" aria-label="ยืนยันการซื้อ" className="glass-card space-y-4 rounded-3xl p-4 sm:p-5">
        <div className="space-y-1">
          <h2 className="font-normal">ตกลงซื้อ?</h2>
          <p className="text-sm text-muted">เลือกทั้งใบหรือบางรายการ บันทึกเป็นประวัติซื้อ ไม่เปลี่ยนแถวใบเสนอราคา</p>
        </div>
        {purchaseTarget ? (
          <>
            <dl className="space-y-2 text-sm text-ink">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">ร้าน</dt>
                <dd className="truncate text-end">{purchaseTarget.seller}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">เลขที่ใบ</dt>
                <dd className="truncate text-end">{purchaseTarget.docNumber || "—"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">ยอดใบ</dt>
                <dd className="num text-end">
                  {purchaseTarget.total > 0 ? withoutZeroFraction(purchaseTarget.totalLabel) : "—"}
                </dd>
              </div>
            </dl>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-ink">รายการที่จะซื้อ</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={`text-xs text-muted underline-offset-2 hover:underline ${focusRing}`}
                    disabled={purchasing}
                    onClick={() => {
                      const bought = purchasedItemsFor(purchaseTarget.docId);
                      setPurchaseSelectedIds(
                        purchaseTarget.lines.map((line) => line.rowId).filter((id) => id && !bought.has(id)),
                      );
                    }}
                  >
                    เลือกที่เหลือ
                  </button>
                  <button
                    type="button"
                    className={`text-xs text-muted underline-offset-2 hover:underline ${focusRing}`}
                    disabled={purchasing}
                    onClick={() => setPurchaseSelectedIds([])}
                  >
                    ล้าง
                  </button>
                </div>
              </div>
              <ul className="max-h-[min(14rem,40vh)] space-y-1.5 overflow-y-auto rounded-2xl border border-[var(--line)] bg-white p-2">
                {purchaseTarget.lines.map((line) => {
                  const bought = purchasedItemsFor(purchaseTarget.docId).has(line.rowId);
                  const checked = bought || purchaseSelectedIds.includes(line.rowId);
                  return (
                    <li key={line.rowId}>
                      <label
                        className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-xl px-2 py-2 ${
                          bought ? "bg-[var(--tone-positive-bg)] opacity-80" : "hover:bg-[var(--glass-fill-subtle)]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className={`mt-1 size-4 shrink-0 accent-[var(--emerald)] ${focusRing}`}
                          checked={checked}
                          disabled={purchasing || bought}
                          onChange={(event) => togglePurchaseLine(line.rowId, event.target.checked)}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-ink">{line.name || "—"}</span>
                          <span className="num block text-xs text-muted">
                            {line.quantity} {line.unit}
                            {line.lineAmount ? ` · ${withoutZeroFraction(line.lineAmount)}` : ""}
                            {bought ? " · ซื้อแล้ว" : ""}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              <p className="text-xs text-muted">เลือกแล้ว {purchaseSelectedIds.length} รายการ</p>
            </div>
          </>
        ) : null}
        <Field label="วันที่ซื้อ">
          <TextInput
            inputMode="numeric"
            placeholder="วว-ดด-ปปปป"
            autoComplete="off"
            value={purchaseDate}
            onChange={(event) => setPurchaseDate(event.target.value)}
            onBlur={() => setPurchaseDate(formatDisplayDate(purchaseDate))}
            disabled={purchasing}
          />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="cancel" className="min-h-11" disabled={purchasing} onClick={() => setPurchaseTarget(null)}>
            ยกเลิก
          </Button>
          <Button
            type="button"
            variant="primary"
            className="min-h-11"
            disabled={purchasing || purchaseSelectedIds.length === 0}
            onClick={() => void confirmPurchase()}
          >
            {purchasing ? "กำลังบันทึก…" : "ยืนยันซื้อ"}
          </Button>
        </div>
      </div>
    </DismissibleOverlay>

    <DismissibleOverlay
      open={pickSheets != null}
      onDismiss={() => setPickSheets(null)}
      contentClassName="mx-auto w-full max-w-[min(24rem,calc(100%-0.5rem))]"
    >
      <div role="dialog" aria-modal="true" aria-label="ยืนยันชีตที่จะบันทึก" className="glass-card space-y-3 rounded-3xl p-4 sm:p-5">
        <h2 className="font-normal">บันทึกลงชีตนี้</h2>
        <ul className="flex flex-col gap-3">
          {(pickSheets ?? []).map((sheet) => {
            const current = sheet.id === app.spreadsheetId;
            const label = sheet.title && sheet.title !== sheet.id ? sheet.title : "ชีต";
            return (
              <li key={sheet.id}>
                <button
                  type="button"
                  className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl border border-transparent px-3 text-start text-sm shadow-[0_1px_2px_rgba(58,82,120,0.06)] transition duration-200 touch-manipulation hover:-translate-y-0.5 hover:border-[var(--line)] hover:shadow-[0_12px_28px_rgba(58,82,120,0.18)] ${focusRing} ${current ? "bg-[var(--tone-positive-bg)]" : "bg-white"}`}
                  onClick={() => {
                    setPickSheets(null);
                    app.setSpreadsheetId(sheet.id);
                    void saveToSheet(sheet.id);
                  }}
                >
                  <span className="truncate">{label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </DismissibleOverlay>

    <ConfirmDialog
      open={sameFileOpen}
      onDismiss={() => setSameFileOpen(false)}
      title="ไฟล์เดิม"
      description="ข้อมูลเหมือนเดิม จึงไม่บันทึกลง Google Sheet และ Drive"
      confirmLabel="รับทราบ"
      tone="notice"
    />

    <ConfirmDialog
      open={confirmSave}
      onDismiss={() => setConfirmSave(false)}
      title="บันทึกชุดนี้?"
      description="ข้อมูลลง Google Sheet ไฟล์ต้นฉบับลงโฟลเดอร์ Lnwcost ใน Drive ไฟล์เกิน 4 MB บันทึกไม่ได้"
      confirmLabel="บันทึก"
      tone="neutral"
      onConfirm={() => {
        setConfirmSave(false);
        void requestSheetSync();
      }}
    />

    <ConfirmDialog
      open={confirmUnsync}
      onDismiss={() => setConfirmUnsync(false)}
      title="ยกเลิกการบันทึกชุดนี้?"
      description="แถวในชีตหาย ไฟล์ในหน้านี้ยังอยู่"
      confirmLabel="ยกเลิกบันทึก"
      pending={unsyncing}
      onConfirm={() => {
        setConfirmUnsync(false);
        void unsyncQuotesFromSheet(quotes.map((quote) => quote.id));
      }}
    />

    <ConfirmDialog
      open={confirmDismiss}
      onDismiss={() => setConfirmDismiss(false)}
      title={source === "upload" && sheetSaved ? "เอาการ์ดออก?" : "ลบรายการนี้?"}
      description={source === "upload" && sheetSaved ? "ชีตไม่เปลี่ยน" : undefined}
      confirmLabel={source === "upload" && sheetSaved ? "นำออก" : "ลบ"}
      onConfirm={() => {
        setConfirmDismiss(false);
        onDismiss();
      }}
    />

    <ConfirmDialog
      open={Boolean(syncNote)}
      onDismiss={() => setSyncNote("")}
      title={syncNote || "รับทราบ"}
      confirmLabel="รับทราบ"
      tone="notice"
    />
    </>
  );
}
