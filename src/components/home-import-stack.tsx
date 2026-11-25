"use client";

import { useRouter } from "next/navigation";
import { AnimatePresence, useReducedMotion } from "framer-motion";
import { lnwSpringLayout, motion } from "@/components/motion-provider";
import { ChevronDown, CloudOff, Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type SyntheticEvent } from "react";
import { useApp } from "@/components/app-state";
import { PoEditor } from "@/components/po-editor";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PurchaseSyncNoticeBody } from "@/components/purchase-sync-notice";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { SheetCreateDialog } from "@/components/sheet-create-dialog";
import { ImportQuoteDocumentPreview } from "@/components/import-quote-document-preview";
import { LucideGlyph, UiIcons } from "@/components/icons";
import {
  BentoTile,
  Button,
  EditableGroupNameInput,
  editableGroupNameFieldClass,
  focusRing,
  GlassHintIconButton,
  LineItemDetail,
  QtyStepper,
  ThaiDateInput,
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
import { normalizeFlexibleDate, todayIsoDate } from "@/lib/dates";
import { tryDec, money } from "@/lib/money";
import { formatBaht, formatQtyAmount, parseQtyNumber } from "@/utils/format";
import { createSmoothPercent } from "@/lib/smooth-percent";
import { useSmoothPercent } from "@/hooks/use-smooth-percent";
import { detachOwnCompany, type CompanyIdentity } from "@/lib/companies/own-party";
import { mergeVendorFields } from "@/lib/import/merge-vendor-fields";
import { pdfPlainText } from "@/lib/pdf/client-render";
import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";
import { displaySellerName, resolveSellerParty } from "@/lib/parties/seller-from-draft";
import type { DraftDocument } from "@/types/procurement";
import { ensureCompanies, forgetIssuedPo, listIssuedPos, rememberIssuedPo } from "@/lib/companies/store";
import type { PoLaunch } from "@/lib/po/types";
import { buildPurchaseConfirmPdf, buildPurchaseOrderPdf, loadPoFont } from "@/lib/po/pdf";
import {
  defaultCompany,
  poDocumentInput,
  purchaseBundleFolderName,
  reservePoNumber,
} from "@/lib/purchase/documents";

const SHEET_PRESENCE_GRACE_MS = 20_000;

function parsePurchaseQty(value: string): number {
  return parseQtyNumber(value);
}

function formatPurchaseQty(value: number): string {
  return formatQtyAmount(value);
}

const presenceCache = new Map<string, { at: number; ids: string[] }>();
type PurchasePresence = {
  purchasedSourceDocIds: string[];
  purchasedItemIdsByDoc: Record<string, string[]>;
};

const purchasePresenceCache = new Map<string, { at: number; value: PurchasePresence }>();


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
  sellerAddress: string;
  sellerTaxId: string;
  sellerPhone: string;
  sellerContact: string;
  billDiscount: string;
  docNumber: string;
  note: string;
  fileName: string;
  driveUrl?: string;
  driveFileId?: string;
  mimeType: string;
  blob?: Blob;
  lines: {
    rowId: string;
    name: string;
    spec: string;
    quantity: string;
    unit: string;
    lineAmount: string;
    unitPrice: string;
    discount: string;
  }[];
  total: number;
  totalLabel: string;
};

function purchaseLineNameWithoutIndex(name: string, sequence: number): string {
  const trimmed = name.trim();
  const lead = trimmed.match(/^(\d+)[.)]?\s+/);
  if (!lead) return trimmed;
  if (Number(lead[1]) === sequence) return trimmed.slice(lead[0].length).trim() || trimmed;
  return trimmed;
}

function purchaseLineTotal(line: QuoteView["lines"][number], qtyText: string): string {
  const qty = parsePurchaseQty(qtyText);
  if (qty <= 0) return "—";
  const unit = Number.parseFloat(line.unitPrice.replace(/,/g, ""));
  if (Number.isFinite(unit)) {
    return withoutZeroFraction(formatBaht(String(Math.round(unit * qty * 100) / 100)));
  }
  return line.lineAmount ? withoutZeroFraction(line.lineAmount) : "—";
}

function PurchaseLineScroller({ children }: { children: ReactNode }) {
  const scrollerRef = useRef<HTMLUListElement>(null);
  const dragRef = useRef<{ y: number; scroll: number } | null>(null);
  const [bar, setBar] = useState({ show: false, top: 0, height: 36 });
  const sync = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const overflow = el.scrollHeight - el.clientHeight;
    if (overflow <= 1) {
      setBar((prev) => (prev.show ? { show: false, top: 0, height: 36 } : prev));
      return;
    }
    const height = Math.max(36, (el.clientHeight / el.scrollHeight) * el.clientHeight);
    const top = (el.scrollTop / overflow) * (el.clientHeight - height);
    setBar({ show: true, top, height });
  }, []);
  useEffect(() => {
    sync();
    const el = scrollerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => observer.disconnect();
  }, [children, sync]);

  const onThumbDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const el = scrollerRef.current;
    if (!el) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { y: event.clientY, scroll: el.scrollTop };
  };
  const onThumbMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const el = scrollerRef.current;
    const drag = dragRef.current;
    if (!el || !drag) return;
    const overflow = el.scrollHeight - el.clientHeight;
    const travel = Math.max(1, el.clientHeight - bar.height);
    el.scrollTop = drag.scroll + ((event.clientY - drag.y) / travel) * overflow;
  };
  const onThumbUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <ul
        ref={scrollerRef}
        onScroll={sync}
        className="purchase-lines-scroll min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain rounded-xl border border-[var(--line)] bg-white p-1 pr-3.5"
      >
        {children}
      </ul>
      {bar.show ? (
        <button
          type="button"
          aria-label="เลื่อนรายการ"
          className="absolute top-1 right-0.5 w-2.5 cursor-grab touch-none rounded-full bg-[#b4b4b4] active:cursor-grabbing"
          style={{ height: bar.height - 8, transform: `translateY(${bar.top}px)` }}
          onPointerDown={onThumbDown}
          onPointerMove={onThumbMove}
          onPointerUp={onThumbUp}
          onPointerCancel={onThumbUp}
        />
      ) : null}
    </div>
  );
}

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

async function refillMissingVendor(
  item: QueueRecord,
  companies: CompanyIdentity[],
  spreadsheetId: string,
): Promise<QueueRecord> {
  const current = resolveSellerParty(detachOwnCompany(item.draft, companies), item.fileName, companies);
  if (current.name) return item;
  const file = item.blob ?? item.previewBlob;
  if (!file) return item;
  const bytes = await file.arrayBuffer();
  let draft = detachOwnCompany(item.draft, companies);
  const plain = await pdfPlainText(bytes.slice(0)).catch(() => "");
  if (plain.trim()) {
    const parsed = parseProcurementMarkdown(plain);
    draft = detachOwnCompany(
      mergeVendorFields(draft, {
        lines: draft.lines,
        warnings: [],
        note: draft.note,
        supplierName: parsed.meta.supplierName,
        sellerAddress: parsed.meta.sellerAddress,
        sellerTaxId: parsed.meta.sellerTaxId,
        sellerPhone: parsed.meta.sellerPhone,
        salesperson: parsed.meta.salesperson,
      }),
      companies,
    );
  }
  let party = resolveSellerParty(draft, item.fileName, companies);
  if (!party.name && spreadsheetId) {
    const taxIds = [...plain.matchAll(/(?<!\d)(\d{13})(?!\d)/g)].map((match) => match[1] ?? "");
    const response = await fetch(`/api/sheets/history?spreadsheetId=${encodeURIComponent(spreadsheetId)}`);
    const data = (await response.json().catch(() => ({}))) as {
      suppliers?: { supplierName?: string; taxId?: string }[];
    };
    const known = (data.suppliers ?? []).find((row) => {
      const tax = (row.taxId ?? "").replace(/\D/g, "");
      return tax.length === 13 && taxIds.includes(tax) && (row.supplierName ?? "").trim();
    });
    if (known?.supplierName) {
      draft.supplierName = known.supplierName.trim();
      if (!draft.sellerTaxId) draft.sellerTaxId = (known.taxId ?? "").replace(/\D/g, "");
      party = resolveSellerParty(draft, item.fileName, companies);
    }
  }
  if (party.name) draft.supplierName = party.name;
  if (!party.name) return item;
  const next = { ...item, draft, updatedAt: new Date().toISOString() };
  await putQueueItem(next);
  return next;
}

function toView(item: QueueRecord, companies: CompanyIdentity[]): QuoteView {
  const detached = detachOwnCompany(item.draft, companies);
  const pricing = priceBill(draftToPricing(detached));
  const archiveTotal = quickCompareArchiveTotal(item.draft);
  const archiveDec = archiveTotal ? tryDec(archiveTotal.replace(/,/g, "")) : null;
  const displayTotal = archiveDec ? money(archiveDec) : pricing.calculatedTotal;
  const displayAmount = archiveDec ? displayTotal : pricing.calculatedTotal;
  const party = resolveSellerParty(detached, item.fileName, companies);
  return {
    id: item.id,
    docId: item.draft.docId,
    seller: displaySellerName(party),
    sellerAddress: party.address,
    sellerTaxId: party.taxId,
    sellerPhone: party.phone,
    sellerContact: party.contact,
    billDiscount: item.draft.billDiscount?.trim() || "0",
    docNumber: item.draft.docNumber.trim(),
    note: item.draft.note,
    fileName: item.fileName,
    driveUrl: item.driveUrl,
    driveFileId: item.driveFileId,
    mimeType: item.mimeType,
    blob: queuePreviewBlob(item),
    lines: pricing.lines.map((line) => {
      const source = item.draft.lines.find((draftLine) => draftLine.rowId === line.rowId);
      return {
        rowId: line.rowId,
        name: line.name,
        spec: source?.spec?.trim() ?? "",
        quantity: line.originalQuantity,
        unit: line.originalUnit,
        lineAmount: archiveDec ? formatBaht(displayAmount) : formatBaht(line.lineAmount),
        unitPrice: formatBaht(line.effectiveUnitPrice),
        discount: source?.lineDiscount?.trim() || "0",
      };
    }),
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
              <td className="max-w-[min(22rem,48vw)] px-2 py-2 md:px-3">
                <LineItemDetail
                  name={line.name}
                  spec={line.spec}
                  pricingMeta={{
                    unit: line.unit,
                    unitPrice: line.unitPrice,
                    discount: line.discount,
                    total: line.lineAmount,
                  }}
                />
              </td>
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
          className={`relative z-[1] inline-flex${unsyncing && unsyncPercent != null ? " invisible" : ""}`}
          animate={reduceMotion || (unsyncing && unsyncPercent != null) ? false : { scale: unsyncing ? 1.06 : 1 }}
          transition={lnwSpringLayout}
        >
          <LucideGlyph icon={CloudOff} size={17} className="text-[var(--color-destructive)]" />
        </motion.span>
        {unsyncing && unsyncPercent != null ? (
          <span className="num pointer-events-none absolute left-1/2 top-1/2 z-[1] -translate-x-1/2 -translate-y-1/2 text-[11px] leading-none tracking-tight text-[var(--color-destructive)] tabular-nums">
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
          className={`relative z-[1] inline-flex${syncing && syncPercent != null ? " invisible" : ""}`}
          animate={
            reduceMotion || (syncing && syncPercent != null)
              ? false
              : { scale: sheetSaved ? 1.14 : syncing ? 1.06 : 1 }
          }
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
            className={`num pointer-events-none absolute left-1/2 top-1/2 z-[1] -translate-x-1/2 -translate-y-1/2 text-[11px] leading-none tracking-tight tabular-nums ${percentTone}`}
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
  const router = useRouter();
  const [poLaunch, setPoLaunch] = useState<PoLaunch | null>(null);
  const addFileRef = useRef<HTMLInputElement>(null);
  const [addingFiles, setAddingFiles] = useState(false);
  const [quotes, setQuotes] = useState<QuoteView[]>([]);
  const [expanded, setExpanded] = useState(initialExpanded);
  const [confirmDismiss, setConfirmDismiss] = useState(false);
  const [unsyncing, setUnsyncing] = useState(false);
  /** Queue ids ที่กำลังยกเลิก — หนึ่งใบ = แสดง % บน thumbnail */
  const [unsyncTargetIds, setUnsyncTargetIds] = useState<string[] | null>(null);
  const [confirmUnsync, setConfirmUnsync] = useState(false);
  const [confirmSave, setConfirmSave] = useState(false);
  const [sameFileOpen, setSameFileOpen] = useState(false);
  const [duplicateNames, setDuplicateNames] = useState<string[]>([]);
  const [driveFolders, setDriveFolders] = useState<{ id: string; name: string }[]>([]);
  const [pickedFolderId, setPickedFolderId] = useState("");
  const [pickedSheetId, setPickedSheetId] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [pickSheets, setPickSheets] = useState<LinkedSheet[] | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [sheetDocIds, setSheetDocIds] = useState<Set<string> | null>(null);
  const [purchasedDocIds, setPurchasedDocIds] = useState<Set<string>>(new Set());
  const [purchasedItemIdsByDoc, setPurchasedItemIdsByDoc] = useState<Record<string, string[]>>({});
  const [purchaseTarget, setPurchaseTarget] = useState<QuoteView | null>(null);
  const [purchaseSelectedIds, setPurchaseSelectedIds] = useState<string[]>([]);
  const [purchaseQtyByRowId, setPurchaseQtyByRowId] = useState<Record<string, string>>({});
  const [purchaseIncludeVat, setPurchaseIncludeVat] = useState(true);
  const [saveBeforeOrder, setSaveBeforeOrder] = useState<"purchase" | "po" | null>(null);
  const [purchaseDate, setPurchaseDate] = useState(todayIsoDate);
  const [purchaseSellerContact, setPurchaseSellerContact] = useState("");
  const [purchaseBuyerName, setPurchaseBuyerName] = useState("");
  const [purchaseBuyerFromSettings, setPurchaseBuyerFromSettings] = useState(false);
  const [purchasing, setPurchasing] = useState(false);
  const [saveProgress, setSaveProgress] = useState<{ percent: number; step: string } | null>(null);
  const [saveProgressCancelable, setSaveProgressCancelable] = useState(false);
  const [saveProgressReversing, setSaveProgressReversing] = useState(false);
  const saveStepRef = useRef("");
  const saveProgressReversingRef = useRef(false);
  const purchaseCancelRef = useRef(false);
  const purchaseAbortRef = useRef<AbortController | null>(null);
  const purchaseUploadXhrRef = useRef<XMLHttpRequest | null>(null);
  const purchaseArtifactsRef = useRef<{
    bundleFolderId?: string;
    purchaseId?: string;
    issuedPoId?: string;
    queueRevert?: { quoteId: string; driveFileId?: string; driveUrl?: string };
    syncedQueueId?: string;
    syncedDocId?: string;
    syncedDriveFileId?: string;
  }>({});
  const purchaseRollbackDoneRef = useRef(false);
  const purchaseRollbackRunningRef = useRef(false);
  const saveProgressLiveRef = useRef(false);
  const saveProgressCtrl = useRef(
    createSmoothPercent((percent) => {
      if (!saveProgressLiveRef.current) return;
      setSaveProgress({ percent, step: saveStepRef.current });
    }),
  );
  const syncSmooth = useSmoothPercent();
  const unsyncSmooth = useSmoothPercent();
  const purchaseAfterSaveRef = useRef(false);
  const pendingPurchaseRef = useRef<{
    quote: QuoteView;
    selectedIds: string[];
    qtyByRowId: Record<string, string>;
  } | null>(null);
  const [groupPurchaseOpen, setGroupPurchaseOpen] = useState(false);
  const purchaseFolderRef = useRef<string | undefined>(undefined);
  /** dev: เปิดโมdal ซื้อซ้ำได้แม้ชีตบันทึกครบแล้ว (ทดสอบ flow) */
  const purchaseDevBypassRef = useRef(false);
  const syncedAtRef = useRef<Map<string, number>>(new Map());
  const savingRef = useRef(false);
  const [syncNotice, setSyncNotice] = useState<{
    title: string;
    description?: ReactNode;
    descriptionClassName?: string;
    wide?: boolean;
  } | null>(null);
  function showSyncMessage(title: string, description?: ReactNode) {
    setSyncNotice(description ? { title, description } : { title });
  }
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
      const rows = await ensureCompanies();
      const companies = rows.map((row) => ({ legalName: row.legalName, taxId: row.taxId }));
      const next: QuoteView[] = [];
      for (const id of queueIds) {
        const item = await getQueueItem(id);
        if (!item) continue;
        const ready = app.online ? await refillMissingVendor(item, companies, app.spreadsheetId) : item;
        next.push(toView(ready, companies));
      }
      if (!cancelled) setQuotes(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [queueIds, app.items, app.online]);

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
      const orphanFileIds: string[] = [];
      const orphanItems: QueueRecord[] = [];
      for (const id of queueIds) {
        const item = await getQueueItem(id);
        if (!item) continue;
        if (sheetDocIds.has(item.draft.docId)) continue;
        const syncedAt = syncedAtRef.current.get(item.draft.docId);
        if (syncedAt != null && Date.now() - syncedAt < SHEET_PRESENCE_GRACE_MS) continue;
        if (item.status !== "synced" && !item.driveFileId) continue;
        if (cancelled) return;
        if (item.driveFileId) {
          orphanFileIds.push(item.driveFileId);
          orphanItems.push(item);
        } else if (item.status === "synced") {
          await putQueueItem({
            ...item,
            status: "queued",
            error: undefined,
            updatedAt: new Date().toISOString(),
          });
          changed = true;
        }
      }
      const trashed = new Set<string>();
      if (orphanFileIds.length > 0) {
        const driveResponse = await fetch("/api/drive/file", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fileIds: orphanFileIds }),
        });
        const driveData = (await driveResponse.json().catch(() => ({}))) as { trashed?: string[] };
        if (driveResponse.ok) for (const fileId of driveData.trashed ?? []) trashed.add(fileId);
      }
      if (cancelled) return;
      for (const item of orphanItems) {
        const fileGone = !item.driveFileId || trashed.has(item.driveFileId);
        if (!fileGone && item.status !== "synced") continue;
        await putQueueItem({
          ...item,
          status: "queued",
          driveFileId: fileGone ? undefined : item.driveFileId,
          driveUrl: fileGone ? undefined : item.driveUrl,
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
    void refreshPurchasedPresence(true);
  }, [refreshPurchasedPresence, purchasing, queueIds.length, source, sheetSaved]);

  function purchasedItemsFor(docId: string): Set<string> {
    return new Set(purchasedItemIdsByDoc[docId] ?? []);
  }

  function purchaseSelectionBought(docId: string): Set<string> {
    if (purchaseDevBypassRef.current) return new Set();
    return purchasedItemsFor(docId);
  }

  function quotePurchaseState(quote: QuoteView): "none" | "partial" | "full" {
    if (purchasedDocIds.has(quote.docId)) return "full";
    const bought = purchasedItemsFor(quote.docId);
    if (bought.size === 0) return "none";
    const lineIds = quote.lines.map((line) => line.rowId).filter(Boolean);
    if (lineIds.length > 0 && lineIds.every((id) => bought.has(id))) return "full";
    return "partial";
  }

  async function draftWithVendorFromSource(
    item: QueueRecord,
    companies: CompanyIdentity[],
  ): Promise<DraftDocument> {
    const filled = await refillMissingVendor(item, companies, app.spreadsheetId);
    return filled.draft;
  }

  async function quoteWithResolvedSeller(quote: QuoteView): Promise<QuoteView> {
    const companies = await ensureCompanies();
    const identities = companies.map((row) => ({ legalName: row.legalName, taxId: row.taxId }));
    const item = await getQueueItem(quote.id);
    if (!item) return quote;
    const draft = await draftWithVendorFromSource(item, identities);
    const party = resolveSellerParty(draft, item.fileName, identities);
    return {
      ...quote,
      seller: displaySellerName(party),
      sellerAddress: party.address,
      sellerTaxId: party.taxId,
      sellerPhone: party.phone,
      sellerContact: party.contact,
    };
  }

  async function openPurchaseConfirm(quote: QuoteView) {
    if (!app.signedIn) {
      showSyncMessage("ล็อกอินก่อนบันทึกการซื้อ");
      return;
    }
    if (!app.spreadsheetId) {
      showSyncMessage("เชื่อมชีตก่อนบันทึกการซื้อ");
      return;
    }
    if (quotePurchaseState(quote) === "full" && process.env.NODE_ENV !== "development") {
      showSyncMessage("ใบนี้บันทึกการซื้อครบแล้ว");
      return;
    }
    const repurchaseDev =
      process.env.NODE_ENV === "development" && quotePurchaseState(quote) === "full";
    purchaseDevBypassRef.current = repurchaseDev;
    const bought = purchasedItemsFor(quote.docId);
    const available = quote.lines
      .map((line) => line.rowId)
      .filter((id) => id && (repurchaseDev || !bought.has(id)));
    const qtyMap: Record<string, string> = {};
    for (const line of quote.lines) {
      if (!line.rowId) continue;
      qtyMap[line.rowId] = line.quantity.trim() || "1";
    }
    setPurchaseDate(todayIsoDate());
    setPurchaseSelectedIds(available);
    setPurchaseQtyByRowId(qtyMap);
    setPurchaseIncludeVat(true);
    const enriched = await quoteWithResolvedSeller(quote);
    const companies = await ensureCompanies();
    const company = defaultCompany(companies);
    const settingsBuyer = company?.buyerName.trim() ?? "";
    setPurchaseSellerContact("");
    setPurchaseBuyerFromSettings(Boolean(settingsBuyer));
    setPurchaseBuyerName(settingsBuyer);
    setPurchaseTarget(enriched);
  }

  function resolvedPurchaseBuyerName(company: { buyerName: string } | null): string {
    const fromSettings = company?.buyerName.trim() ?? "";
    if (fromSettings) return fromSettings;
    return purchaseBuyerName.trim();
  }

  function purchaseBuyerReady(): boolean {
    return purchaseBuyerFromSettings || purchaseBuyerName.trim().length > 0;
  }

  function togglePurchaseLine(rowId: string, checked: boolean) {
    setPurchaseSelectedIds((prev) => {
      if (checked) return prev.includes(rowId) ? prev : [...prev, rowId];
      return prev.filter((id) => id !== rowId);
    });
  }

  function applyPurchaseQty(rowId: string, nextQty: number) {
    setPurchaseQtyByRowId((prev) => ({ ...prev, [rowId]: formatPurchaseQty(nextQty) }));
    if (nextQty <= 0) {
      setPurchaseSelectedIds((prev) => prev.filter((id) => id !== rowId));
      return;
    }
    setPurchaseSelectedIds((prev) => (prev.includes(rowId) ? prev : [...prev, rowId]));
  }

  function stepPurchaseQty(rowId: string, delta: number) {
    if (purchasing) return;
    const current = parsePurchaseQty(purchaseQtyByRowId[rowId] ?? "1");
    applyPurchaseQty(rowId, Math.max(0, current + delta));
  }

  function setPurchaseQtyRaw(rowId: string, raw: string) {
    if (purchasing) return;
    setPurchaseQtyByRowId((prev) => ({ ...prev, [rowId]: raw }));
    const parsed = parsePurchaseQty(raw);
    if (parsed > 0) {
      setPurchaseSelectedIds((prev) => (prev.includes(rowId) ? prev : [...prev, rowId]));
    }
  }

  function commitPurchaseQty(rowId: string, raw: string) {
    if (purchasing) return;
    applyPurchaseQty(rowId, parsePurchaseQty(raw));
  }

  function quoteNeedsArchive(quote: QuoteView): boolean {
    return onSheetByQueueId.get(quote.id) !== true || !quote.driveUrl;
  }

  function aimSaveProgress(percent: number, step: string) {
    if (saveProgressReversingRef.current) return;
    saveStepRef.current = step;
    setSaveProgress((prev) => ({ percent: prev?.percent ?? 0, step }));
    saveProgressCtrl.current.aim(percent);
  }

  function beginSaveProgress(step: string, options?: { cancelable?: boolean }) {
    if (saveProgressReversingRef.current) return;
    saveStepRef.current = step;
    saveProgressLiveRef.current = true;
    setSaveProgressCancelable(Boolean(options?.cancelable));
    setSaveProgressReversing(false);
    saveProgressReversingRef.current = false;
    saveProgressCtrl.current.reset(0);
    setSaveProgress({ percent: 0, step });
    saveProgressCtrl.current.aim(2);
  }

  function closeSaveProgress() {
    saveProgressLiveRef.current = false;
    saveProgressCtrl.current.stop();
    setSaveProgress(null);
    setSaveProgressCancelable(false);
    setSaveProgressReversing(false);
    saveProgressReversingRef.current = false;
  }

  function finishPurchaseCancel() {
    saveProgressLiveRef.current = false;
    saveProgressReversingRef.current = false;
    purchaseRollbackDoneRef.current = false;
    purchaseRollbackRunningRef.current = false;
    purchaseCancelRef.current = false;
    purchaseAbortRef.current = null;
    purchaseArtifactsRef.current = {};
    saveProgressCtrl.current.stop();
    setSaveProgress(null);
    setSaveProgressCancelable(false);
    setSaveProgressReversing(false);
    setPurchasing(false);
    showSyncMessage("ยกเลิกการซื้อและย้อนกลับแล้ว");
  }

  function fetchWithTimeout(input: string, init: RequestInit = {}, ms = 20000): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
  }

  async function runPurchaseRollback() {
    if (purchaseRollbackRunningRef.current) return;
    purchaseRollbackRunningRef.current = true;
    const artifacts = { ...purchaseArtifactsRef.current };
    const spreadsheetId = app.spreadsheetId;
    try {
      if (artifacts.purchaseId && spreadsheetId) {
        saveStepRef.current = "ย้อนบันทึกชีต";
        setSaveProgress((prev) => (prev ? { ...prev, step: "ย้อนบันทึกชีต" } : null));
        await fetchWithTimeout("/api/sheets/purchase", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            spreadsheetId,
            purchaseId: artifacts.purchaseId,
          }),
        });
      }
      if (artifacts.syncedDocId && spreadsheetId) {
        saveStepRef.current = "ย้อนใบเสนอราคาในชีต";
        setSaveProgress((prev) => (prev ? { ...prev, step: "ย้อนใบเสนอราคาในชีต" } : null));
        await fetchWithTimeout("/api/sheets/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ spreadsheetId, docIds: [artifacts.syncedDocId] }),
        });
        syncedAtRef.current.delete(artifacts.syncedDocId);
        setSheetDocIds((prev) => {
          if (!prev) return prev;
          const next = new Set(prev);
          next.delete(artifacts.syncedDocId!);
          return next;
        });
      }
      if (artifacts.bundleFolderId) {
        saveStepRef.current = "ลบโฟลเดอร์และเอกสาร";
        setSaveProgress((prev) => (prev ? { ...prev, step: "ลบโฟลเดอร์และเอกสาร" } : null));
        await fetchWithTimeout(
          `/api/drive/folder?folderId=${encodeURIComponent(artifacts.bundleFolderId)}`,
          { method: "DELETE" },
        );
      }
      if (artifacts.syncedDriveFileId) {
        await fetchWithTimeout("/api/drive/file", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fileIds: [artifacts.syncedDriveFileId] }),
        });
      }
      if (artifacts.issuedPoId) {
        await forgetIssuedPo(artifacts.issuedPoId);
      }
      if (artifacts.syncedQueueId) {
        const queued = await getQueueItem(artifacts.syncedQueueId);
        if (queued) {
          await putQueueItem({
            ...queued,
            status: "queued",
            driveFileId: artifacts.queueRevert?.driveFileId,
            driveUrl: artifacts.queueRevert?.driveUrl,
            error: undefined,
            updatedAt: new Date().toISOString(),
          });
        }
      } else if (artifacts.queueRevert) {
        const queued = await getQueueItem(artifacts.queueRevert.quoteId);
        if (queued) {
          await putQueueItem({
            ...queued,
            driveFileId: artifacts.queueRevert.driveFileId,
            driveUrl: artifacts.queueRevert.driveUrl,
            updatedAt: new Date().toISOString(),
          });
        }
      }
      void refreshPurchasedPresence(true);
      void refreshSheetPresence(true);
      void app.refreshQueue();
    } catch {
      showSyncMessage("ยกเลิกแล้ว แต่ย้อนกลับบางส่วนไม่สำเร็จ ตรวจชีตและ Drive");
    } finally {
      finishPurchaseCancel();
    }
  }

  function cancelPurchaseProgress() {
    if (!saveProgressCancelable || saveProgressReversingRef.current) return;
    purchaseCancelRef.current = true;
    purchaseAbortRef.current?.abort();
    purchaseUploadXhrRef.current?.abort();
    purchaseUploadXhrRef.current = null;
    purchaseRollbackDoneRef.current = false;
    saveStepRef.current = "กำลังยกเลิก";
    saveProgressReversingRef.current = true;
    setSaveProgressReversing(true);
    setSaveProgressCancelable(false);
    setSaveProgress((prev) => (prev ? { ...prev, step: "กำลังยกเลิก" } : { percent: 0, step: "กำลังยกเลิก" }));
    saveProgressCtrl.current.aim(0, true);
    void runPurchaseRollback();
    window.setTimeout(() => {
      if (saveProgressReversingRef.current) finishPurchaseCancel();
    }, 25000);
  }

  function purchaseCancelled(): boolean {
    return purchaseCancelRef.current;
  }

  function launchFromQuote(quote: QuoteView, ids: string[], qtyMap: Record<string, string>): PoLaunch {
    const picked = new Set(ids);
    const lines = quote.lines
      .filter((line) => picked.has(line.rowId) && parsePurchaseQty(qtyMap[line.rowId] ?? line.quantity) > 0)
      .map((line) => ({
        id: line.rowId,
        description: [line.name, line.spec].filter(Boolean).join("\n"),
        quantity: qtyMap[line.rowId] ?? line.quantity,
        unit: line.unit,
        unitPrice: line.unitPrice,
        discount: line.discount || "0",
      }));
    return {
      lockLines: true,
      lockSeller: true,
      docDate: purchaseDate,
      includeVat: purchaseIncludeVat,
      billDiscount: lines.length === quote.lines.length ? quote.billDiscount || "0" : "0",
      sellerName: quote.seller === "ไม่ระบุผู้ขาย" ? "" : quote.seller,
      sellerAddress: quote.sellerAddress,
      sellerTaxId: quote.sellerTaxId,
      sellerPhone: quote.sellerPhone,
      sellerContact: purchaseSellerContact.trim(),
      driveFileId: quote.driveFileId,
      lines,
    };
  }

  async function openPo(
    quote: QuoteView,
    ids: string[],
    qtyMap: Record<string, string>,
    buyerName?: string,
  ) {
    const rows = await ensureCompanies();
    if (rows.length === 0) {
      router.push("/settings?company=required");
      return;
    }
    const enriched = await quoteWithResolvedSeller(quote);
    const resolvedBuyer =
      buyerName?.trim() || resolvedPurchaseBuyerName(defaultCompany(rows));
    setPoLaunch({ ...launchFromQuote(enriched, ids, qtyMap), buyerName: resolvedBuyer });
    setPurchaseTarget(null);
    setGroupPurchaseOpen(false);
    pendingPurchaseRef.current = null;
  }

  async function continueOrder(kind: "purchase" | "po") {
    const companies = await ensureCompanies();
    const company = defaultCompany(companies);
    const buyerName = resolvedPurchaseBuyerName(company);
    if (!buyerName) {
      showSyncMessage("กรอกชื่อผู้สั่งซื้อก่อนยืนยัน");
      return;
    }
    if (kind === "po") {
      const pending = pendingPurchaseRef.current;
      const quote = pending?.quote ?? purchaseTarget;
      if (!quote) return;
      const qtyMap = pending?.qtyByRowId ?? purchaseQtyByRowId;
      const selected = (pending?.selectedIds ?? purchaseSelectedIds).filter(
        (id) => parsePurchaseQty(qtyMap[id] ?? "0") > 0,
      );
      if (selected.length === 0) {
        showSyncMessage("เลือกอย่างน้อย 1 รายการ");
        return;
      }
      void openPo(quote, selected, qtyMap, buyerName);
      return;
    }
    void confirmPurchase();
  }

  async function uploadBytesToFolder(
    bytes: Uint8Array,
    fileName: string,
    folderId: string,
    signal?: AbortSignal,
  ): Promise<{ ok: boolean; id?: string; url?: string }> {
    const body = new FormData();
    body.set("file", new Blob([bytes as BlobPart], { type: "application/pdf" }), fileName);
    body.set("folderId", folderId);
    try {
      const response = await fetch("/api/drive/upload", { method: "POST", body, signal });
      const data = (await response.json().catch(() => ({}))) as { id?: string; url?: string; error?: string };
      return {
        ok: response.ok && Boolean(data.id && data.url),
        id: data.id,
        url: data.url,
      };
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      return { ok: false };
    }
  }

  function uploadPurchaseFile(
    file: Blob,
    fileName: string,
    folderId: string | undefined,
    onRatio: (ratio: number) => void,
  ): Promise<{ ok: boolean; id?: string; url?: string }> {
    return new Promise((resolve) => {
      const body = new FormData();
      body.set("file", file, fileName || "upload");
      if (folderId) body.set("folderId", folderId);
      const xhr = new XMLHttpRequest();
      purchaseUploadXhrRef.current = xhr;
      xhr.open("POST", "/api/drive/upload");
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) onRatio(event.loaded / event.total);
      };
      xhr.onload = () => {
        const saved = (() => {
          try {
            return JSON.parse(xhr.responseText) as { id?: string; url?: string };
          } catch {
            return {};
          }
        })();
        resolve({
          ok: xhr.status >= 200 && xhr.status < 300 && Boolean(saved.id && saved.url),
          id: saved.id,
          url: saved.url,
        });
      };
      xhr.onerror = () => {
        purchaseUploadXhrRef.current = null;
        resolve({ ok: false });
      };
      xhr.onabort = () => resolve({ ok: false });
      xhr.onloadend = () => {
        if (xhr !== purchaseUploadXhrRef.current) return;
        purchaseUploadXhrRef.current = null;
      };
      xhr.send(body);
    });
  }

  function requestOrder(kind: "purchase" | "po") {
    const quote = purchaseTarget;
    if (!quote) return;
    pendingPurchaseRef.current = {
      quote,
      selectedIds: purchaseSelectedIds,
      qtyByRowId: purchaseQtyByRowId,
    };
    if (kind === "po") {
      void continueOrder("po");
      return;
    }
    if (quoteNeedsArchive(quote)) {
      setSaveBeforeOrder(kind);
      return;
    }
    void continueOrder(kind);
  }

  function orderSupplier(quote: QuoteView, kind: "purchase" | "po") {
    if (kind === "po") {
      const bought = purchasedItemsFor(quote.docId);
      const available = quote.lines.map((line) => line.rowId).filter((id) => id && !bought.has(id));
      if (available.length === 0) {
        showSyncMessage(`ใบของ ${quote.seller} ไม่มีรายการเหลือ`);
        return;
      }
      const qtyMap: Record<string, string> = {};
      for (const line of quote.lines) {
        if (!line.rowId) continue;
        qtyMap[line.rowId] = line.quantity.trim() || "1";
      }
      void openPo(quote, available, qtyMap);
      return;
    }
    if (!app.signedIn) {
      showSyncMessage("ล็อกอินก่อนบันทึกการซื้อ");
      return;
    }
    if (!app.spreadsheetId) {
      showSyncMessage("เชื่อมชีตก่อนบันทึกการซื้อ");
      return;
    }
    if (quotePurchaseState(quote) === "full") {
      showSyncMessage(`ใบของ ${quote.seller} บันทึกการซื้อครบแล้ว`);
      return;
    }
    setGroupPurchaseOpen(false);
    openPurchaseConfirm(quote);
  }

  async function ensurePurchaseQuoteOnSheet(quote: QuoteView): Promise<boolean> {
    if (!app.spreadsheetId) return false;
    const present = await fetchSheetDocIds(app.spreadsheetId, true);
    if (present?.has(quote.docId)) return true;
    const item = await getQueueItem(quote.id);
    if (!item) {
      showSyncMessage("ไม่พบใบนี้ในรายการนำเข้า จึงยังไม่สร้างโฟลเดอร์");
      return false;
    }
    const companies = await ensureCompanies();
    const draft = detachOwnCompany(item.draft, companies);
    if (draft !== item.draft) {
      item.draft = draft;
      await putQueueItem({ ...item, draft, updatedAt: new Date().toISOString() });
    }
    const response = await fetch("/api/sheets/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spreadsheetId: app.spreadsheetId, drafts: [draft] }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      error?: string;
      results?: { docId: string; ok: boolean; error?: string }[];
    };
    const result = data.results?.find((row) => row.docId === item.draft.docId);
    if (!response.ok || result?.ok !== true) {
      showSyncMessage(result?.error ?? data.error ?? "บันทึกใบลงชีตไม่สำเร็จ จึงยังไม่สร้างโฟลเดอร์");
      return false;
    }
    await putQueueItem({
      ...item,
      status: "synced",
      blob: item.blob,
      previewBlob: item.previewBlob ?? item.blob,
      error: undefined,
      updatedAt: new Date().toISOString(),
    });
    syncedAtRef.current.set(item.draft.docId, Date.now());
    setSheetDocIds((prev) => {
      const next = new Set(prev ?? []);
      next.add(item.draft.docId);
      return next;
    });
    purchaseArtifactsRef.current.syncedQueueId = item.id;
    purchaseArtifactsRef.current.syncedDocId = item.draft.docId;
    return true;
  }

  async function confirmPurchase() {
    const pending = pendingPurchaseRef.current;
    const quote = pending?.quote ?? purchaseTarget;
    const selectedIds = pending?.selectedIds ?? purchaseSelectedIds;
    const qtyByRowId = pending?.qtyByRowId ?? purchaseQtyByRowId;
    if (!quote || !app.spreadsheetId || purchasing) return;
    const activeIds = selectedIds.filter(
      (id) => parsePurchaseQty(qtyByRowId[id] ?? "1") > 0,
    );
    if (activeIds.length === 0) {
      pendingPurchaseRef.current = null;
      showSyncMessage("เลือกรายการที่จะซื้ออย่างน้อยหนึ่งรายการ");
      return;
    }
    const companiesForSeller = await ensureCompanies();
    const storedQuote = await getQueueItem(quote.id);
    const companiesForSellerIdentities = companiesForSeller.map((row) => ({
      legalName: row.legalName,
      taxId: row.taxId,
    }));
    const recorded = storedQuote
      ? await draftWithVendorFromSource(storedQuote, companiesForSellerIdentities)
      : null;
    if (storedQuote && recorded) {
      const party = resolveSellerParty(recorded, storedQuote.fileName, companiesForSellerIdentities);
      quote.seller = displaySellerName(party);
      quote.sellerAddress = party.address;
      quote.sellerTaxId = party.taxId;
      quote.sellerPhone = party.phone;
      quote.sellerContact = party.contact;
    }
    const seller = storedQuote
      ? resolveSellerParty(recorded ?? storedQuote.draft, storedQuote.fileName, companiesForSellerIdentities).name
      : quote.seller === "ไม่ระบุผู้ขาย"
        ? ""
        : quote.seller;
    const purchasedAt = normalizeFlexibleDate(purchaseDate);
    if (!purchasedAt) {
      pendingPurchaseRef.current = null;
      showSyncMessage("ใส่วันที่ซื้อเป็น วว-ดด-ปปปป");
      return;
    }
    const allIds = quote.lines.map((line) => line.rowId).filter(Boolean);
    const qtyUnchanged = activeIds.every((id) => {
      const line = quote.lines.find((item) => item.rowId === id);
      if (!line) return true;
      return formatPurchaseQty(parsePurchaseQty(qtyByRowId[id] ?? line.quantity)) === formatPurchaseQty(parsePurchaseQty(line.quantity));
    });
    const buyingAll =
      allIds.length > 0 &&
      allIds.every((id) => activeIds.includes(id)) &&
      activeIds.length === allIds.length;
    const itemQty = Object.fromEntries(
      activeIds.map((id) => [id, qtyByRowId[id] ?? "1"]),
    );
    purchaseCancelRef.current = false;
    purchaseAbortRef.current = new AbortController();
    const purchaseSignal = purchaseAbortRef.current.signal;
    const keptSync = {
      syncedQueueId: purchaseArtifactsRef.current.syncedQueueId,
      syncedDocId: purchaseArtifactsRef.current.syncedDocId,
      syncedDriveFileId: purchaseArtifactsRef.current.syncedDriveFileId,
      queueRevert: purchaseArtifactsRef.current.queueRevert,
    };
    purchaseArtifactsRef.current = keptSync;
    purchaseRollbackDoneRef.current = false;
    purchaseRollbackRunningRef.current = false;
    setPurchasing(true);
    beginSaveProgress("สร้างโฟลเดอร์และเอกสาร", { cancelable: true });
    let bundleFolderUrl = "";
    try {
      aimSaveProgress(8, "เตรียมเลข PO");
      if (purchaseCancelled()) return;
      const companies = await ensureCompanies();
      const company = defaultCompany(companies);
      if (!company) {
        showSyncMessage("ตั้งค่าบริษัทในเมนูตั้งค่าก่อนยืนยันการซื้อ");
        return;
      }
      const buyerName = resolvedPurchaseBuyerName(company);
      if (!buyerName) {
        showSyncMessage("กรอกชื่อผู้สั่งซื้อก่อนยืนยัน");
        return;
      }
      const issued = await listIssuedPos(company.id);
      const poNumber = reservePoNumber(
        issued.map((row) => row.number),
        purchasedAt,
      );
      const folderName = purchaseBundleFolderName(poNumber, seller, quote.docNumber);

      aimSaveProgress(12, "บันทึกใบลงชีต");
      if (purchaseCancelled()) return;
      const quoteOnSheet = await ensurePurchaseQuoteOnSheet(quote);
      if (!quoteOnSheet || purchaseCancelled()) return;

      aimSaveProgress(16, "สร้างโฟลเดอร์ใน Drive");
      if (purchaseCancelled()) return;
      const folderResponse = await fetch("/api/drive/folder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: folderName }),
        signal: purchaseSignal,
      });
      const folderData = (await folderResponse.json().catch(() => ({}))) as {
        error?: string;
        id?: string;
        url?: string;
      };
      if (!folderResponse.ok || !folderData.id || !folderData.url) {
        showSyncMessage(folderData.error ?? "สร้างโฟลเดอร์ไม่สำเร็จ");
        return;
      }
      const bundleFolderId = folderData.id;
      bundleFolderUrl = folderData.url;
      purchaseArtifactsRef.current.bundleFolderId = bundleFolderId;
      if (purchaseCancelled()) return;

      aimSaveProgress(30, "สร้าง PDF");
      if (purchaseCancelled()) return;
      const launch = launchFromQuote(quote, activeIds, qtyByRowId);
      const font = await loadPoFont();
      const logo = company.logo ? new Uint8Array(await company.logo.arrayBuffer()) : null;
      const docInput = poDocumentInput(company, {
        number: poNumber,
        docDate: purchasedAt,
        includeVat: purchaseIncludeVat,
        billDiscount: launch.billDiscount,
        sellerName: launch.sellerName,
        sellerAddress: launch.sellerAddress,
        sellerTaxId: launch.sellerTaxId,
        sellerPhone: launch.sellerPhone,
        sellerContact: launch.sellerContact,
        buyerName,
        logo,
        lines: launch.lines.map(({ id: _lineId, ...line }) => line),
      });
      const [poPdf, confirmPdf] = await Promise.all([
        buildPurchaseOrderPdf(docInput, font),
        buildPurchaseConfirmPdf(docInput, font),
      ]);

      aimSaveProgress(48, "อัปโหลด PDF");
      if (purchaseCancelled()) return;
      const poUpload = await uploadBytesToFolder(poPdf, `${poNumber}.pdf`, bundleFolderId, purchaseSignal);
      const confirmUpload = await uploadBytesToFolder(
        confirmPdf,
        `${poNumber}-ยืนยัน.pdf`,
        bundleFolderId,
        purchaseSignal,
      );

      aimSaveProgress(62, "คัดลอกใบเสนอราคา");
      if (purchaseCancelled()) return;
      let quoteArchived = false;
      if (quote.driveFileId) {
        const copyResponse = await fetch("/api/drive/copy", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileId: quote.driveFileId,
            parentFolderId: bundleFolderId,
            name: quote.docNumber ? `ใบเสนอราคา ${quote.docNumber}` : undefined,
          }),
          signal: purchaseSignal,
        });
        quoteArchived = copyResponse.ok;
      } else {
        const queued = await getQueueItem(quote.id);
        const file = queued?.blob ?? queued?.previewBlob;
        if (queued && file) {
          const uploaded = await uploadPurchaseFile(file, queued.fileName || "quote.pdf", bundleFolderId, (ratio) => {
            aimSaveProgress(62 + Math.round(ratio * 12), "อัปโหลดใบเสนอราคา");
          });
          if (uploaded.ok && uploaded.id && uploaded.url) {
            quoteArchived = true;
          }
        }
      }

      aimSaveProgress(82, "บันทึก purchases");
      if (purchaseCancelled()) return;
      const response = await fetch("/api/sheets/purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: purchaseSignal,
        body: JSON.stringify({
          spreadsheetId: app.spreadsheetId,
          docId: quote.docId,
          purchasedAt,
          itemRowIds:
            buyingAll && qtyUnchanged && quotePurchaseState(quote) === "none" ? undefined : activeIds,
          itemQty: buyingAll && qtyUnchanged && quotePurchaseState(quote) === "none" ? undefined : itemQty,
          includeVat: purchaseIncludeVat,
          poNumber,
          folderUrl: bundleFolderUrl,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        purchaseId?: string;
        unchanged?: boolean;
        duplicate?: boolean;
        scope?: string;
        lineCount?: number;
      };
      if (!response.ok) {
        await fetch(`/api/drive/folder?folderId=${encodeURIComponent(bundleFolderId)}`, { method: "DELETE" });
        purchaseArtifactsRef.current.bundleFolderId = undefined;
        showSyncMessage(data.error ?? "บันทึกการซื้อไม่สำเร็จ จึงลบโฟลเดอร์ใน Drive แล้ว");
        return;
      }
      if (response.ok && !data.unchanged && !data.duplicate && data.purchaseId) {
        purchaseArtifactsRef.current.purchaseId = data.purchaseId;
      }
      if (purchaseCancelled()) return;
      if (!data.unchanged && !data.duplicate && poUpload.ok) {
        const issuedPoId = `${company.id}:${poNumber}`;
        await rememberIssuedPo({
          id: issuedPoId,
          companyId: company.id,
          number: poNumber,
          docDate: purchasedAt,
          supplierName: seller,
          driveUrl: poUpload.url,
          driveFileId: poUpload.id,
          createdAt: new Date().toISOString(),
        });
        purchaseArtifactsRef.current.issuedPoId = issuedPoId;
      }
      if (purchaseCancelled()) return;
      aimSaveProgress(100, "บันทึกครบแล้ว");
      setPurchaseTarget(null);
      await refreshPurchasedPresence(true);
      if (data.unchanged || data.duplicate) {
        setSyncNotice({
          title: "ซื้อรายการนี้ไว้แล้ว",
          description: `รายการที่เลือกมีในชีตแล้ว โฟลเดอร์ชื่อ ${folderName}`,
        });
        return;
      }
      const scopeNote =
        data.scope === "selected_lines"
          ? `${data.lineCount ?? selectedIds.length} รายการ`
          : "ทั้งใบ";
      setSyncNotice({
        title: "บันทึกการซื้อแล้ว",
        description: (
          <PurchaseSyncNoticeBody
            poNumber={poNumber}
            seller={seller}
            scopeLabel={scopeNote}
            folderUrl={bundleFolderUrl}
            pdfsOk={poUpload.ok && confirmUpload.ok}
            hasQuote={quoteArchived}
          />
        ),
        descriptionClassName: "w-full text-left text-sm leading-relaxed",
        wide: true,
      });
    } catch (error) {
      if (purchaseCancelled() || (error instanceof DOMException && error.name === "AbortError")) return;
      showSyncMessage("บันทึกการซื้อไม่สำเร็จ");
    } finally {
      pendingPurchaseRef.current = null;
      purchaseFolderRef.current = undefined;
      if (saveProgressReversingRef.current) {
        void runPurchaseRollback();
        return;
      }
      setPurchasing(false);
      purchaseAbortRef.current = null;
      closeSaveProgress();
    }
  }

  async function requestSheetSync() {
    if (savingRef.current || sheetSaved) return;
    if (!app.online) {
      showSyncMessage("ออฟไลน์ บันทึกเมื่อเชื่อมต่อได้");
      return;
    }
    if (!app.signedIn) {
      showSyncMessage("ล็อกอินก่อนบันทึก");
      return;
    }
    const known = sheetsForAccount(app.accountId, app.spreadsheetId);
    if (known.length >= 1) {
      setPickedFolderId("");
      setPickedSheetId(app.spreadsheetId || known[0]!.id);
      setPickSheets(known);
      void fetch("/api/drive/folder")
        .then((response) => response.json())
        .then((data: { folders?: { id: string; name: string }[] }) => {
          const rows = data.folders ?? [];
          setDriveFolders(rows);
          setPickedFolderId((current) => current || rows[0]?.id || "");
        })
        .catch(() => setDriveFolders([]));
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
        showSyncMessage(data.error ?? "สร้างชีตไม่สำเร็จ");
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

  async function saveToSheet(spreadsheetId: string, folderId?: string) {
    if (savingRef.current || sheetSaved || !spreadsheetId) return;
    if (!app.online) {
      showSyncMessage("ออฟไลน์ บันทึกเมื่อเชื่อมต่อได้");
      return;
    }
    if (!app.signedIn) {
      showSyncMessage("ล็อกอินก่อนบันทึก");
      return;
    }
    setSyncing(true);
    savingRef.current = true;
    syncSmooth.start();
    setSyncNotice(null);
    if (purchaseAfterSaveRef.current) {
      beginSaveProgress("กำลังบันทึกลงชีต");
    }
    let ok = 0;
    let failed = 0;
    let unchanged = 0;
    let lastError = "";
    let processed = 0;
    try {
      const onlyQueueId = purchaseAfterSaveRef.current
        ? pendingPurchaseRef.current?.quote.id
        : undefined;
      if (purchaseAfterSaveRef.current && !onlyQueueId) {
        purchaseAfterSaveRef.current = false;
        showSyncMessage("ไม่พบใบที่จะบันทึกก่อนยืนยันการซื้อ");
        return;
      }
      const pending: QueueRecord[] = [];
      for (const id of queueIds) {
        if (onlyQueueId && id !== onlyQueueId) continue;
        const item = await getQueueItem(id);
        if (!item) continue;
        if (onSheetByQueueId.get(id) === true) continue;
        pending.push(item);
      }
      const total = pending.length;
      const bump = () => {
        const percent = total > 0 ? Math.min(100, Math.round((processed / total) * 100)) : 100;
        syncSmooth.aim(percent);
        if (purchaseAfterSaveRef.current) {
          aimSaveProgress(Math.max(8, Math.round(percent * 0.7)), "กำลังบันทึกลงชีตและ Drive");
        }
      };
      if (total === 0) {
        if (!purchaseAfterSaveRef.current) showSyncMessage("บันทึกครบแล้ว");
        else {
          purchaseAfterSaveRef.current = false;
          await confirmPurchase();
        }
        return;
      }
      if (purchaseAfterSaveRef.current) aimSaveProgress(36, "กำลังบันทึกลงชีต");
      const companies = await ensureCompanies();
      const skipped: string[] = [];
      let driveFailed = 0;
      let driveSaved = 0;
      for (let index = 0; index < pending.length; index += SHEETS_SYNC_CHUNK) {
        const chunk = pending.slice(index, index + SHEETS_SYNC_CHUNK);
        const response = await fetch("/api/sheets/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
          spreadsheetId,
          drafts: await Promise.all(
            chunk.map(async (item) => {
              const draft = detachOwnCompany(item.draft, companies);
              if (draft !== item.draft) {
                item.draft = draft;
                await putQueueItem({ ...item, draft, updatedAt: new Date().toISOString() });
              }
              return draft;
            }),
          ),
        }),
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
              if (folderId) body.set("folderId", folderId);
              const uploaded = await fetch("/api/drive/upload", { method: "POST", body });
              const saved = (await uploaded.json().catch(() => ({}))) as { id?: string; url?: string };
              if (!uploaded.ok || !saved.id || !saved.url) driveFailed += 1;
              else {
                driveSaved += 1;
                item.driveFileId = saved.id;
                item.driveUrl = saved.url;
                if (purchaseAfterSaveRef.current) {
                  purchaseArtifactsRef.current.syncedDriveFileId = saved.id;
                }
              }
            }
          }
          if (purchaseAfterSaveRef.current && succeeded && !sameData) {
            purchaseArtifactsRef.current.syncedQueueId = item.id;
            purchaseArtifactsRef.current.syncedDocId = item.draft.docId;
            purchaseArtifactsRef.current.queueRevert = {
              quoteId: item.id,
              driveFileId: undefined,
              driveUrl: undefined,
            };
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
            skipped.push(item.fileName || item.draft.docNumber || item.draft.docId);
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
      const continuePurchase = purchaseAfterSaveRef.current && failed === 0;
      if (skipped.length > 0 && !continuePurchase) {
        setDuplicateNames(skipped);
        setSameFileOpen(true);
      }
      const summary =
        failed === 0
          ? driveSaved > 0
            ? `บันทึกลงชีตและ Drive แล้ว ${ok} ใบ`
            : `บันทึกลงชีตแล้ว ${ok} ใบ`
          : `บันทึกได้ ${ok} ใบ · ไม่สำเร็จ ${failed} ใบ`;
      const driveNote = driveFailed > 0 ? ` · ไฟล์ลง Drive ไม่สำเร็จ ${driveFailed} ไฟล์` : "";
      if ((ok > 0 || failed > 0) && !continuePurchase) {
        const headline = `${summary}${driveNote}`;
        if (lastError && failed > 0) {
          setSyncNotice({ title: headline, description: lastError });
        } else {
          showSyncMessage(headline);
        }
      }
      purchaseAfterSaveRef.current = false;
      if (continuePurchase) {
        await confirmPurchase();
      }
    } finally {
      savingRef.current = false;
      setSyncing(false);
      syncSmooth.clear();
    }
  }

  async function unsyncQuotesFromSheet(ids: string[]) {
    if (unsyncing || !app.signedIn || !app.spreadsheetId) return;
    const docIds: string[] = [];
    const driveFileIds: string[] = [];
    for (const id of ids) {
      const item = await getQueueItem(id);
      if (!item || item.status !== "synced") continue;
      docIds.push(item.draft.docId);
      if (item.driveFileId) driveFileIds.push(item.driveFileId);
    }
    if (docIds.length === 0) {
      showSyncMessage("ใบนี้ยังไม่อยู่ในชีต");
      return;
    }
    setUnsyncing(true);
    unsyncSmooth.start();
    setUnsyncTargetIds(ids.length === 1 ? ids : null);
    try {
      unsyncSmooth.aim(12);
      const response = await fetch("/api/sheets/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spreadsheetId: app.spreadsheetId, docIds }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; removed?: number };
      if (!response.ok) {
        showSyncMessage(data.error ?? "ยกเลิกการบันทึกไม่สำเร็จ");
        return;
      }
      const alreadyGone = !data.removed;
      unsyncSmooth.aim(ids.length === 1 ? 42 : 55);
      const trashed = new Set<string>();
      let driveNote = "";
      if (driveFileIds.length > 0) {
        const driveResponse = await fetch("/api/drive/file", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fileIds: driveFileIds }),
        });
        const driveData = (await driveResponse.json().catch(() => ({}))) as { error?: string; trashed?: string[] };
        for (const fileId of driveData.trashed ?? []) trashed.add(fileId);
        if (!driveResponse.ok) driveNote = driveData.error ?? "ลบไฟล์ใน Drive ไม่สำเร็จ";
      }
      unsyncSmooth.aim(ids.length === 1 ? 72 : 82);
      const removedIds = new Set(docIds);
      let processed = 0;
      for (const id of ids) {
        const item = await getQueueItem(id);
        if (!item || !removedIds.has(item.draft.docId)) continue;
        syncedAtRef.current.delete(item.draft.docId);
        const fileGone = !item.driveFileId || trashed.has(item.driveFileId);
        await putQueueItem({
          ...item,
          status: "queued",
          driveFileId: fileGone ? undefined : item.driveFileId,
          driveUrl: fileGone ? undefined : item.driveUrl,
          error: undefined,
          updatedAt: new Date().toISOString(),
        });
        processed += 1;
        unsyncSmooth.aim(Math.min(100, Math.round((processed / docIds.length) * 100)));
      }
      setSheetDocIds((prev) => {
        if (!prev) return prev;
        const next = new Set(prev);
        for (const docId of docIds) next.delete(docId);
        return next;
      });
      await app.refreshQueue();
      await refreshSheetPresence(true);
      await refreshPurchasedPresence(true);
      unsyncSmooth.aim(100);
      const count = data.removed ?? 0;
      showSyncMessage(
        alreadyGone
          ? driveNote
            ? `ไม่มีแถวในชีตแล้ว เคลียร์สถานะในหน้านี้ — ${driveNote}`
            : driveFileIds.length > 0
              ? "ไม่มีแถวในชีตแล้ว เคลียร์สถานะและนำไฟล์ออกจาก Drive"
              : "ไม่มีแถวในชีตแล้ว เคลียร์สถานะในหน้านี้"
          : driveNote
            ? `นำข้อมูลออกจากชีตแล้ว ${count} ใบ — ${driveNote}`
            : driveFileIds.length > 0
              ? `นำข้อมูลออกจากชีตและ Drive แล้ว ${count} ใบ`
              : `นำข้อมูลออกจากชีตแล้ว ${count} ใบ`,
      );
    } finally {
      setUnsyncing(false);
      unsyncSmooth.clear();
      setUnsyncTargetIds(null);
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
        if (notice) showSyncMessage(notice);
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
      <GlassHintIconButton
        hint="ตกลงซื้อทั้งกลุ่ม"
        ariaLabel="ตกลงซื้อทั้งกลุ่ม"
        disabled={purchasing || quotes.length === 0}
        onClick={() => {
          setPurchaseDate(todayIsoDate());
          setGroupPurchaseOpen(true);
        }}
      >
        <LucideGlyph icon={ShoppingCart} size={17} />
      </GlassHintIconButton>
      {source === "upload" ? (
        <ImportStackSheetSyncButton
          syncing={syncing}
          sheetSaved={sheetSaved}
          syncPercent={syncSmooth.display}
          onClick={() => setConfirmSave(true)}
        />
      ) : null}
      {source === "upload" && (sheetSaved || unsyncing) ? (
        <ImportStackSheetUnsyncButton
          unsyncing={unsyncing && unsyncTargetIds == null}
          unsyncPercent={unsyncing && unsyncTargetIds == null ? unsyncSmooth.display : null}
          disabled={syncing || unsyncing}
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
        <div className="home-import-documents lnw-scrollbar-h scroll-mt-24 p-3 pb-4 md:p-4 md:pb-5">
          <div className="flex flex-nowrap items-stretch gap-4">
            {quotesByPrice.map((quote) => {
              const rank = ranks.get(quote.id) ?? null;
              const sheetSynced = source === "upload" && onSheetByQueueId.get(quote.id) === true;
              return (
                <div key={quote.id} className="flex w-[9.5rem] shrink-0 flex-col overflow-visible sm:w-[10.25rem]">
                  <ImportQuoteDocumentPreview
                    blob={quote.blob}
                    mimeType={quote.mimeType}
                    fileName={quote.fileName}
                    cacheKey={quote.id}
                    className="aspect-[3/4] min-h-[11.5rem] w-full"
                    sheetSynced={sheetSynced}
                    onUnsync={
                      sheetSynced ? () => void unsyncQuotesFromSheet([quote.id]) : undefined
                    }
                    unsyncing={unsyncing && unsyncTargetIds?.includes(quote.id) === true}
                    unsyncPercent={
                      unsyncing && unsyncTargetIds?.includes(quote.id) ? unsyncSmooth.display : null
                    }
                    onRemove={source === "upload" ? () => void removeQuote(quote.id) : undefined}
                    purchase={{
                      state: quotePurchaseState(quote),
                      disabled: purchasing,
                      onClick: () => openPurchaseConfirm(quote),
                    }}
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
                  </div>
                </div>
              );
            })}
          </div>
        </div>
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
      onDismiss={() => {
        purchaseAfterSaveRef.current = false;
        setCreateOpen(false);
      }}
      onConfirm={() => void createThenSync()}
    />

    <DismissibleOverlay
      open={groupPurchaseOpen}
      onDismiss={() => {
        if (!purchasing) setGroupPurchaseOpen(false);
      }}
      contentClassName="mx-auto w-full max-w-[min(28rem,calc(100%-0.5rem))]"
    >
      <div role="dialog" aria-modal="true" aria-label="ตกลงซื้อทั้งกลุ่ม" className="glass-card space-y-4 rounded-3xl p-4 sm:p-5">
        <h2 className="font-normal">ตกลงซื้อทั้งกลุ่ม?</h2>
        <p className="text-sm text-muted">แยกตามซัพพลายเออร์ ทั้งสร้างใบ PO และยืนยันการซื้อ</p>
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--glass-fill-subtle)] px-3 py-2">
          <div className="flex items-center gap-3 text-sm text-ink">
            <span className="shrink-0">วันที่สั่งซื้อ</span>
            <ThaiDateInput compact value={purchaseDate} onChange={setPurchaseDate} disabled={purchasing} />
          </div>
          <button
            type="button"
            aria-pressed={purchaseIncludeVat}
            disabled={purchasing}
            className={`spring min-h-7 shrink-0 touch-manipulation rounded-xl px-2.5 text-xs disabled:opacity-40 ${
              purchaseIncludeVat
                ? "glass-chip tone-surface tone-surface--positive text-emerald"
                : `glass-chip tone-surface tone-surface--neutral text-muted ${focusRing}`
            }`}
            onClick={() => setPurchaseIncludeVat((on) => !on)}
          >
            +vat
          </button>
        </div>
        <ul className="flex max-h-[min(24rem,50vh)] flex-col gap-2 overflow-y-auto">
          {quotes.map((quote) => {
            const state = quotePurchaseState(quote);
            const bought = purchasedItemsFor(quote.docId);
            const remaining = quote.lines.filter((line) => line.rowId && !bought.has(line.rowId));
            return (
              <li key={quote.id} className="space-y-2 rounded-2xl border border-[var(--line)] bg-white px-3 py-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm text-ink">{quote.seller}</p>
                    <p className="truncate text-xs text-muted">{quote.docNumber || "ไม่มีเลขที่"}</p>
                  </div>
                  <p className="num shrink-0 text-sm text-ink">
                    {quote.total > 0 ? withoutZeroFraction(quote.totalLabel) : "—"}
                  </p>
                </div>
                <p className="text-xs text-muted">
                  {state === "full"
                    ? "ซื้อครบแล้ว"
                    : `เหลือ ${remaining.length} รายการ`}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="quiet"
                    className="min-h-11"
                    disabled={purchasing || state === "full"}
                    onClick={() => orderSupplier(quote, "po")}
                  >
                    สร้างใบ PO
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    className="min-h-11"
                    disabled={purchasing || state === "full" || remaining.length === 0}
                    onClick={() => orderSupplier(quote, "purchase")}
                  >
                    ยืนยันการซื้อ
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
        <Button
          type="button"
          variant="cancel"
          className="min-h-11 w-full"
          disabled={purchasing}
          onClick={() => setGroupPurchaseOpen(false)}
        >
          ปิด
        </Button>
      </div>
    </DismissibleOverlay>

    <DismissibleOverlay
      open={purchaseTarget != null && !groupPurchaseOpen}
      onDismiss={() => {
        if (!purchasing) {
          purchaseDevBypassRef.current = false;
          setPurchaseTarget(null);
        }
      }}
      contentClassName="mx-auto flex min-h-0 w-full max-h-[calc(100dvh-1rem)] max-w-[min(24rem,calc(100%-0.35rem))] sm:max-w-[min(30rem,calc(100%-1rem))]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="ยืนยันการซื้อ"
        className="glass-card flex min-h-0 w-full max-h-[calc(100dvh-1rem)] flex-1 flex-col overflow-hidden rounded-2xl p-3 sm:p-4"
      >
        <h2 className="shrink-0 pb-2 text-base font-normal leading-tight sm:text-lg">ยืนยันการซื้อ?</h2>
        {purchaseTarget ? (
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <div className="shrink-0 space-y-2">
            <dl className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-x-2 gap-y-1 rounded-xl border border-[var(--line)] bg-[var(--glass-fill-subtle)] px-2.5 py-2 text-xs text-ink shadow-[0_1px_0_rgba(255,255,255,0.7)_inset] sm:text-sm">
              <dt className="text-muted">ซัพพลายเออร์</dt>
              <dd className="truncate text-end">{purchaseTarget.seller}</dd>
              <dt className="text-muted">เลขที่ใบเสนอราคา</dt>
              <dd className="truncate text-end">{purchaseTarget.docNumber || "—"}</dd>
              <dt className="border-t border-[var(--line)]/70 pt-1 text-muted">ยอดรวม</dt>
              <dd className="num border-t border-[var(--line)]/70 pt-1 text-end">
                {purchaseTarget.total > 0 ? withoutZeroFraction(purchaseTarget.totalLabel) : "—"}
              </dd>
            </dl>
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--line)] bg-[var(--glass-fill-subtle)] px-2.5 py-2 shadow-[0_1px_0_rgba(255,255,255,0.7)_inset] sm:grid-cols-2 sm:gap-x-3">
              <div className="min-w-0 space-y-0.5">
                <label className="text-xs text-muted" htmlFor="purchase-seller-contact">
                  ผู้ติดต่อ (ฝั่งผู้ขาย)
                </label>
                <TextInput
                  id="purchase-seller-contact"
                  value={purchaseSellerContact}
                  disabled={purchasing}
                  placeholder="ชื่อผู้ติดต่อ"
                  className="purchase-party-contact-field"
                  onChange={(event) => setPurchaseSellerContact(event.target.value)}
                />
              </div>
              {purchaseBuyerFromSettings ? (
                <div
                  className="flex min-h-9 flex-col justify-end gap-0.5 sm:justify-center"
                  title="ใช้ชื่อจากตั้งค่าข้อมูลบริษัท"
                >
                  <p className="text-xs text-muted">ผู้สั่งซื้อ</p>
                  <p className="truncate text-end text-sm text-ink sm:text-start">{purchaseBuyerName || "—"}</p>
                </div>
              ) : (
                <div className="min-w-0 space-y-0.5">
                  <label className="text-xs text-muted" htmlFor="purchase-buyer-name">
                    ผู้สั่งซื้อ
                  </label>
                  <TextInput
                    id="purchase-buyer-name"
                    value={purchaseBuyerName}
                    disabled={purchasing}
                    placeholder="ชื่อผู้สั่งซื้อ"
                    className="min-h-9 rounded-xl px-2.5 py-1 text-sm"
                    onChange={(event) => setPurchaseBuyerName(event.target.value)}
                  />
                </div>
              )}
              {!purchaseBuyerFromSettings ? (
                <p className="col-span-full text-[0.6875rem] leading-snug text-muted sm:col-span-2">
                  ตั้งค่าเริ่มต้นผู้สั่งซื้อได้ที่ตั้งค่าข้อมูลบริษัท
                </p>
              ) : null}
            </div>
              <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    className={`glass-btn min-h-8 rounded-xl px-2.5 text-xs text-[var(--emerald-ink)] shadow-[0_1px_2px_rgba(58,82,120,0.08)] ${focusRing}`}
                    disabled={purchasing}
                    onClick={() => {
                      const bought = purchaseSelectionBought(purchaseTarget.docId);
                      setPurchaseSelectedIds(
                        purchaseTarget.lines.map((line) => line.rowId).filter((id) => id && !bought.has(id)),
                      );
                    }}
                  >
                    เลือกทั้งหมด
                  </button>
                  <button
                    type="button"
                    className={`glass-btn min-h-8 rounded-xl px-2.5 text-xs text-muted shadow-[0_1px_2px_rgba(58,82,120,0.08)] ${focusRing}`}
                    disabled={purchasing}
                    onClick={() => setPurchaseSelectedIds([])}
                  >
                    ล้าง
                  </button>
              </div>
            </div>
              <PurchaseLineScroller>
                {purchaseTarget.lines.map((line, lineIndex) => {
                  const bought = purchaseSelectionBought(purchaseTarget.docId).has(line.rowId);
                  const qtyText = purchaseQtyByRowId[line.rowId] ?? line.quantity;
                  const sequence = lineIndex + 1;
                  const lineTotal = purchaseLineTotal(line, qtyText);
                  const checkId = `purchase-line-${line.rowId}`;
                  const checked =
                    bought ||
                    (parsePurchaseQty(qtyText) > 0 && purchaseSelectedIds.includes(line.rowId));
                  return (
                    <li
                      key={line.rowId}
                      className={`grid min-h-0 grid-cols-[auto_auto_minmax(0,1fr)_auto] items-stretch gap-x-1.5 rounded-lg border px-1.5 py-1 shadow-[0_1px_2px_rgba(58,82,120,0.05)] ${
                        bought
                          ? "border-[color-mix(in_srgb,var(--ok)_28%,var(--line))] bg-[var(--tone-positive-bg)]"
                          : checked
                            ? "border-[color-mix(in_srgb,var(--emerald)_30%,var(--line))] bg-white"
                            : "border-[var(--line)]/80 bg-white/70"
                      }`}
                    >
                      <span className="num mt-0.5 w-4 shrink-0 self-start text-center text-xs leading-snug text-muted tabular-nums">
                        {sequence}
                      </span>
                      <input
                        id={checkId}
                        type="checkbox"
                        className={`purchase-line-check mt-0.5 shrink-0 self-start accent-[var(--emerald)] ${focusRing}`}
                        checked={checked}
                        disabled={purchasing || bought}
                        onChange={(event) => togglePurchaseLine(line.rowId, event.target.checked)}
                      />
                      <label htmlFor={checkId} className="min-w-0 cursor-pointer self-stretch">
                        <LineItemDetail
                          name={purchaseLineNameWithoutIndex(line.name, sequence)}
                          spec={line.spec}
                          className="!min-h-0 gap-0.5 py-0"
                          pricingChipsAfterSpec
                          pricingStripVariant="plain"
                          omitPricingKeys={["discount", "total"]}
                          showEmptyPricingKeys={["unit"]}
                          pricingMeta={{
                            unit: line.unit,
                            unitPrice: withoutZeroFraction(line.unitPrice),
                          }}
                        />
                        {bought ? (
                          <span className="mt-0.5 block text-xs text-[var(--ok)]">ยืนยันแล้ว</span>
                        ) : null}
                      </label>
                      <div className="flex min-h-full shrink-0 flex-col items-end self-stretch">
                        {!bought ? (
                          <QtyStepper
                            value={qtyText}
                            itemLabel={line.name}
                            disabled={purchasing}
                            minQty={0}
                            onStep={(delta) => stepPurchaseQty(line.rowId, delta)}
                            onChange={(next) => setPurchaseQtyRaw(line.rowId, next)}
                            onBlur={() => commitPurchaseQty(line.rowId, qtyText)}
                          />
                        ) : null}
                        <span className="mt-auto inline-flex items-baseline gap-1 pb-0.5 text-[0.6875rem] leading-snug">
                          <span className="shrink-0 text-muted">รวม</span>
                          <span className="num text-ink tabular-nums">{lineTotal}</span>
                        </span>
                      </div>
                    </li>
                  );
                })}
              </PurchaseLineScroller>
              <div className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--glass-fill-subtle)] px-2.5 py-1.5 shadow-[0_1px_0_rgba(255,255,255,0.7)_inset]">
                <div className="flex items-center gap-2 text-xs text-ink sm:text-sm">
                  <span className="shrink-0">วันที่สั่งซื้อ</span>
                  <ThaiDateInput compact value={purchaseDate} onChange={setPurchaseDate} disabled={purchasing} />
                </div>
                <p className="num flex shrink-0 items-center justify-end gap-1 text-end text-xs text-ink sm:text-sm">
                  <button
                    type="button"
                    aria-pressed={purchaseIncludeVat}
                    disabled={purchasing}
                    className={`spring min-h-7 shrink-0 touch-manipulation rounded-xl px-2.5 text-xs disabled:opacity-40 ${
                      purchaseIncludeVat
                        ? "glass-chip tone-surface tone-surface--positive text-emerald"
                        : `glass-chip tone-surface tone-surface--neutral text-muted ${focusRing}`
                    }`}
                    onClick={() => setPurchaseIncludeVat((on) => !on)}
                  >
                    +vat
                  </button>
                  <span>
                ยอดรวม{" "}
                {withoutZeroFraction(
                  formatBaht(
                    String(
                      Math.round(
                        purchaseTarget.lines.reduce((sum, line) => {
                          const selected =
                            purchaseSelectionBought(purchaseTarget.docId).has(line.rowId) ||
                            purchaseSelectedIds.includes(line.rowId);
                          if (!selected) return sum;
                          const qty = parsePurchaseQty(purchaseQtyByRowId[line.rowId] ?? line.quantity);
                          const unit = Number.parseFloat(line.unitPrice.replace(/,/g, ""));
                          if (!Number.isFinite(unit) || qty <= 0) return sum;
                          return sum + unit * qty;
                        }, 0) *
                          (purchaseIncludeVat ? 1.07 : 1) *
                          100,
                      ) / 100,
                    ),
                  ),
                )}
                  </span>
              </p>
              </div>
          </div>
        ) : null}
        <div className="mt-2 grid shrink-0 grid-cols-3 gap-1.5 border-t border-[var(--line)]/80 pt-2 sm:mt-3 sm:gap-2 sm:pt-2.5">
          <Button
            type="button"
            variant="cancel"
            className="min-h-10 px-1.5 text-xs sm:min-h-11 sm:px-3 sm:text-sm"
            disabled={purchasing}
            onClick={() => {
              purchaseDevBypassRef.current = false;
              setPurchaseTarget(null);
            }}
          >
            ยกเลิก
          </Button>
          <Button
            type="button"
            variant="quiet"
            className="min-h-10 px-1.5 text-xs sm:min-h-11 sm:px-3 sm:text-sm"
            disabled={purchasing || !purchaseTarget || !purchaseBuyerReady()}
            onClick={() => requestOrder("po")}
          >
            สร้างใบ PO
          </Button>
          <Button
            type="button"
            variant="primary"
            className="min-h-10 px-1.5 text-xs sm:min-h-11 sm:px-3 sm:text-sm"
            disabled={
              purchasing ||
              !purchaseBuyerReady() ||
              purchaseSelectedIds.filter((id) => parsePurchaseQty(purchaseQtyByRowId[id] ?? "1") > 0).length === 0
            }
            onClick={() => requestOrder("purchase")}
          >
            {purchasing ? "กำลังบันทึก…" : "ยืนยันการซื้อ"}
          </Button>
        </div>
      </div>
    </DismissibleOverlay>

    <DismissibleOverlay
      open={saveProgress != null}
      onDismiss={() => undefined}
      contentClassName="mx-auto w-full max-w-[min(22rem,calc(100%-0.5rem))]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="purchase-save-progress-title"
        aria-busy="true"
        className="glass-card space-y-3 rounded-3xl p-5 text-center"
      >
        <h2 id="purchase-save-progress-title" className="font-normal">
          {saveProgressReversing ? "กำลังยกเลิก" : "กำลังบันทึก"}
        </h2>
        <p
          className={`num text-3xl tabular-nums ${saveProgressReversing ? "animate-pulse text-[var(--color-destructive)]" : "text-ink"}`}
          aria-live="polite"
        >
          {saveProgress?.percent ?? 0}%
        </p>
        <div
          className="h-1.5 overflow-hidden rounded-full bg-[var(--line)]"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={saveProgress?.percent ?? 0}
          aria-label={saveProgress?.step ?? (saveProgressReversing ? "กำลังยกเลิก" : "กำลังบันทึก")}
        >
          <div
            className={`h-full rounded-full transition-[width] duration-150 ease-out ${
              saveProgressReversing ? "animate-pulse bg-[var(--color-destructive)]" : "bg-[var(--ok)]"
            }`}
            style={{ width: `${saveProgress?.percent ?? 0}%` }}
          />
        </div>
        <p className={`text-sm ${saveProgressReversing ? "text-[var(--color-destructive)]" : "text-muted"}`}>
          {saveProgress?.step}
        </p>
        {saveProgressCancelable && !saveProgressReversing ? (
          <Button type="button" variant="cancel" className="w-full min-h-11" onClick={cancelPurchaseProgress}>
            ยกเลิก
          </Button>
        ) : null}
      </div>
    </DismissibleOverlay>

    <ConfirmDialog
      open={saveBeforeOrder != null}
      onDismiss={() => {
        pendingPurchaseRef.current = null;
        setSaveBeforeOrder(null);
      }}
      title="บันทึกก่อนสั่งซื้อ?"
      description="ต้องบันทึกข้อมูลลง Sheet และ Drive ก่อนสั่งซื้อหรือสร้างใบ PO"
      confirmLabel="บันทึก"
      onConfirm={() => {
        const kind = saveBeforeOrder;
        setSaveBeforeOrder(null);
        if (kind === "purchase") {
          if (sheetSaved) {
            void confirmPurchase();
            return;
          }
          purchaseAfterSaveRef.current = true;
        }
        void requestSheetSync();
      }}
    />

    <DismissibleOverlay
      open={pickSheets != null}
      onDismiss={() => {
        purchaseAfterSaveRef.current = false;
        setPickSheets(null);
      }}
      contentClassName="mx-auto w-full max-w-[min(24rem,calc(100%-0.5rem))]"
    >
      <div role="dialog" aria-modal="true" aria-label="ยืนยันชีตที่จะบันทึก" className="glass-card space-y-4 rounded-3xl p-4 sm:p-5">
        <h2 className="font-normal">บันทึกลงชีตและ Drive</h2>
        <ul className="flex flex-col gap-2">
          {(pickSheets ?? []).map((sheet) => {
            const current = sheet.id === (pickedSheetId || app.spreadsheetId);
            const label = sheet.title && sheet.title !== sheet.id ? sheet.title : "ชีต";
            return (
              <li key={sheet.id}>
                <button
                  type="button"
                  className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl border border-transparent px-3 text-start text-sm shadow-[0_1px_2px_rgba(58,82,120,0.06)] touch-manipulation ${focusRing} ${current ? "bg-[var(--tone-positive-bg)]" : "bg-white"}`}
                  onClick={() => setPickedSheetId(sheet.id)}
                >
                  <span className="truncate">{label}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="space-y-2">
          <p className="text-sm text-ink">บันทึกลง Drive</p>
          {driveFolders.length === 0 ? (
            <p className="text-sm text-muted">ยังไม่มีโฟลเดอร์ใน Drive</p>
          ) : (
            <ul className="flex max-h-40 flex-col gap-2 overflow-y-auto">
              {driveFolders.map((folder) => {
                const current = folder.id === pickedFolderId;
                return (
                  <li key={folder.id}>
                    <button
                      type="button"
                      className={`flex min-h-11 w-full items-center rounded-2xl border border-transparent px-3 text-start text-sm shadow-[0_1px_2px_rgba(58,82,120,0.06)] touch-manipulation ${focusRing} ${current ? "bg-[var(--tone-positive-bg)]" : "bg-white"}`}
                      onClick={() => setPickedFolderId(folder.id)}
                    >
                      <span className="truncate">{folder.name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="cancel"
            className="min-h-11"
            onClick={() => {
              purchaseAfterSaveRef.current = false;
              setPickSheets(null);
            }}
          >
            ยกเลิก
          </Button>
          <Button
            type="button"
            variant="primary"
            className="min-h-11"
            disabled={!pickedSheetId}
            onClick={() => {
              const sheetId = pickedSheetId;
              const folderId = pickedFolderId;
              purchaseFolderRef.current = folderId || undefined;
              setPickSheets(null);
              app.setSpreadsheetId(sheetId);
              void saveToSheet(sheetId, folderId || undefined);
            }}
          >
            บันทึก
          </Button>
        </div>
      </div>
    </DismissibleOverlay>

    <ConfirmDialog
      open={sameFileOpen}
      onDismiss={() => setSameFileOpen(false)}
      title="ข้อมูลซ้ำ"
      description={
        duplicateNames.length > 0
          ? `ข้ามเพราะข้อมูลในใบเหมือนเดิมทุกอย่าง: ${duplicateNames.join(", ")}`
          : "ข้อมูลเหมือนเดิม จึงไม่บันทึกลง Google Sheet และ Drive"
      }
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
      description="แถวใบเสนอราคา purchases และ purchase_lines หายจากชีต ไฟล์ใน Drive หาย ไฟล์ในหน้านี้ยังอยู่"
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
      open={syncNotice !== null}
      onDismiss={() => setSyncNotice(null)}
      title={syncNotice?.title ?? "รับทราบ"}
      description={syncNotice?.description}
      descriptionClassName={
        syncNotice?.description
          ? (syncNotice.descriptionClassName ?? "text-pretty text-sm leading-relaxed text-muted")
          : undefined
      }
      contentClassName={syncNotice?.wide ? "w-full max-w-md" : undefined}
      confirmLabel="รับทราบ"
      tone="notice"
    />
    <PoEditor launch={poLaunch} onClose={() => setPoLaunch(null)} />
    </>
  );
}
