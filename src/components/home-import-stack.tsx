"use client";

import { useRouter } from "next/navigation";
import { AnimatePresence, useReducedMotion } from "framer-motion";
import { lnwSpringLayout, motion } from "@/components/motion-provider";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type SyntheticEvent } from "react";
import { useApp } from "@/components/app-state";
import { PoEditor } from "@/components/po-editor";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { SheetCreateDialog } from "@/components/sheet-create-dialog";
import { ImportQuoteDocumentPreview } from "@/components/import-quote-document-preview";
import { ImportStackSheetSyncButton } from "@/components/import-stack-sheet-sync-button";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { inferNoticeKind, type NoticeKind } from "@/lib/notice-kind";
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
  Field,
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
import { SyncTargetSummary } from "@/components/sync-target-summary";
import {
  driveFolderTitle,
  isOpaqueSpreadsheetLabel,
  linkedSheetTitle,
} from "@/lib/sync-target-labels";
import {
  isRetiredBundleLinkedSheet,
  forgetSheet,
  fetchActiveSpreadsheetTitleNames,
  readLinkedSheets,
  rememberSheet,
  sheetsForAccount,
  type LinkedSheet,
} from "@/lib/linked-sheets";
import { DATABASE_SHEET_TITLE, defaultSheetBase, suggestedSheetTitle } from "@/lib/sheet-title";
import { normalizeFlexibleDate, todayIsoDate } from "@/lib/dates";
import { tryDec, money } from "@/lib/money";
import { formatBaht, formatQtyAmount, parseQtyNumber } from "@/utils/format";
import { useSmoothPercent } from "@/hooks/use-smooth-percent";
import { detachOwnCompany, type CompanyIdentity } from "@/lib/companies/own-party";
import { mergeVendorFields } from "@/lib/import/merge-vendor-fields";
import { pdfPlainText } from "@/lib/pdf/client-render";
import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";
import { contactPersonOnly, displaySellerName, resolveSellerParty } from "@/lib/parties/seller-from-draft";
import type { DraftDocument } from "@/types/procurement";
import { ensureCompanies } from "@/lib/companies/store";
import { pushCompaniesToSheet } from "@/lib/sheets/push-companies";
import type { PoLaunch } from "@/lib/po/types";
import { defaultCompany } from "@/lib/purchase/documents";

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
  sellerEmail: string;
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
    sku: string;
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

function purchaseLineDescription(name: string, sku: string, spec: string): string {
  const title = name.trim();
  const code = sku.trim();
  const titled = code && !title.includes(`(${code})`) ? `${title} (${code})` : title;
  const detail = spec.trim();
  if (!detail || detail === titled) return titled;
  return `${titled}\n${detail}`;
}

function purchaseLineNameWithoutIndex(name: string, sequence: number): string {
  const trimmed = name.trim();
  const lead = trimmed.match(/^(\d+)[.)]?\s+/);
  if (!lead) return trimmed;
  if (Number(lead[1]) === sequence) return trimmed.slice(lead[0].length).trim() || trimmed;
  return trimmed;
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
  const printedTotal =
    item.draft.note.startsWith("อ่าน") ? tryDec(item.draft.statedTotal.replace(/,/g, "")) : null;
  const displayTotal = archiveDec
    ? money(archiveDec)
    : printedTotal && printedTotal.gt(0)
      ? money(printedTotal)
      : pricing.calculatedTotal;
  const displayAmount = archiveDec ? displayTotal : pricing.calculatedTotal;
  const party = resolveSellerParty(detached, item.fileName, companies);
  return {
    id: item.id,
    docId: item.draft.docId,
    seller: displaySellerName(party),
    sellerAddress: party.address,
    sellerTaxId: party.taxId,
    sellerPhone: party.phone,
    sellerEmail: detached.sellerEmail?.trim() || detached.customerEmail?.trim() || "",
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
        sku: source?.sku?.trim() ?? "",
        spec: source?.spec?.trim() ?? "",
        quantity: line.originalQuantity,
        unit: line.originalUnit,
        lineAmount: archiveDec ? formatBaht(displayAmount) : formatBaht(line.lineAmount),
        unitPrice: formatBaht(line.effectiveUnitPrice),
        discount: source?.lineDiscount?.trim() || "0",
      };
    }),
    total: archiveDec
      ? archiveDec.toNumber()
      : printedTotal && printedTotal.gt(0)
        ? printedTotal.toNumber()
        : Number.parseFloat(pricing.calculatedTotal) || 0,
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
  return source === "quick-compare" ? UiIcons.quickCompare : UiIcons.importFromFiles;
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
  const hint =
    unsyncing && unsyncPercent != null
      ? `กำลังยกเลิก… ${Math.round(unsyncPercent)}%`
      : unsyncing
        ? "กำลังยกเลิก…"
        : "ยกเลิกการบันทึกชุดนี้";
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
          <LucideGlyph icon={UiIcons.cloudOff} size={17} className="text-[var(--color-destructive)]" />
        </motion.span>
        {unsyncing && unsyncPercent != null ? (
          <span className="num op-progress-pct--destructive pointer-events-none absolute left-1/2 top-1/2 z-[1] -translate-x-1/2 -translate-y-1/2 text-[11px] leading-none tracking-tight tabular-nums">
            {Math.round(unsyncPercent)}%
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
  const stackTileRef = useRef<HTMLElement>(null);
  const [confirmDismiss, setConfirmDismiss] = useState(false);
  const [unsyncing, setUnsyncing] = useState(false);
  /** null = ทั้งกลุ่ม, [id] = หนึ่งใบ — ใช้เลือก thumbnail ที่อยู่ในขอบเขต */
  const [unsyncTargetIds, setUnsyncTargetIds] = useState<string[] | null>(null);
  const [syncTargetIds, setSyncTargetIds] = useState<string[] | null>(null);
  const syncScopeRef = useRef<string[] | null>(null);
  const [saveConfirmQueueIds, setSaveConfirmQueueIds] = useState<string[] | null>(null);
  const [confirmUnsync, setConfirmUnsync] = useState(false);
  const [confirmSave, setConfirmSave] = useState(false);
  const [saveTargetFolderName, setSaveTargetFolderName] = useState("");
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
  const [purchaseIncludeVat, setPurchaseIncludeVat] = useState(true);
  const [purchaseDate, setPurchaseDate] = useState(todayIsoDate);
  const [groupPurchaseOpen, setGroupPurchaseOpen] = useState(false);
  const syncSmooth = useSmoothPercent();
  const unsyncSmooth = useSmoothPercent();
  const syncedAtRef = useRef<Map<string, number>>(new Map());
  const savingRef = useRef(false);
  const [syncNotice, setSyncNotice] = useState<{
    title: string;
    description?: ReactNode;
    descriptionClassName?: string;
    wide?: boolean;
    noticeKind?: NoticeKind;
  } | null>(null);
  const linkedSheetsList = useMemo(
    () => sheetsForAccount(app.accountId, app.spreadsheetId),
    [app.accountId, app.spreadsheetId],
  );

  const [resolvedSheetTitle, setResolvedSheetTitle] = useState("");

  useEffect(() => {
    if (!app.signedIn || !app.accountId) {
      setResolvedSheetTitle("");
      return;
    }
    const targetId = (pickedSheetId || app.spreadsheetId).trim();
    if (!targetId) {
      setResolvedSheetTitle("");
      return;
    }
    const cached = linkedSheetsList.find((row) => row.id === targetId);
    const cachedTitle = cached?.title?.trim();
    if (cached && cachedTitle && cachedTitle !== cached.id && !isOpaqueSpreadsheetLabel(cachedTitle)) {
      setResolvedSheetTitle(cachedTitle);
      return;
    }
    let cancelled = false;
    void fetch(`/api/sheets/history?spreadsheetId=${encodeURIComponent(targetId)}&view=owner`)
      .then((response) => response.json())
      .then((data: { title?: string; error?: string }) => {
        if (cancelled) return;
        const title = data.title?.trim() ?? "";
        if (title && !isRetiredBundleLinkedSheet(title)) {
          rememberSheet(app.accountId, { id: targetId, title });
          setResolvedSheetTitle(title);
          return;
        }
        if (targetId === app.spreadsheetId) app.setSpreadsheetId("");
        setResolvedSheetTitle(defaultSheetBase());
      })
      .catch(() => {
        if (!cancelled) setResolvedSheetTitle(defaultSheetBase());
      });
    return () => {
      cancelled = true;
    };
  }, [app.accountId, app.signedIn, app.spreadsheetId, app.setSpreadsheetId, linkedSheetsList, pickedSheetId]);

  const syncSheetLabel = useMemo(() => {
    const targetId = app.spreadsheetId || pickedSheetId;
    if (
      !targetId.trim() ||
      resolvedSheetTitle.trim() === DATABASE_SHEET_TITLE ||
      linkedSheetTitle(linkedSheetsList, targetId, resolvedSheetTitle) === defaultSheetBase()
    ) {
      return DATABASE_SHEET_TITLE;
    }
    return linkedSheetTitle(linkedSheetsList, targetId, resolvedSheetTitle);
  }, [app.accountId, app.spreadsheetId, linkedSheetsList, pickedSheetId, resolvedSheetTitle]);

  const syncFolderLabel = useMemo(
    () => driveFolderTitle(driveFolders, pickedFolderId),
    [driveFolders, pickedFolderId],
  );

  useEffect(() => {
    if (!app.signedIn) return;
    let cancelled = false;
    void fetch("/api/drive/folder")
      .then((response) => response.json())
      .then((data: { folders?: { id: string; name: string }[] }) => {
        if (cancelled) return;
        const rows = data.folders ?? [];
        setDriveFolders(rows);
        setPickedFolderId((current) => current || rows[0]?.id || "");
      })
      .catch(() => {
        if (!cancelled) setDriveFolders([]);
      });
    return () => {
      cancelled = true;
    };
  }, [app.accountId, app.signedIn]);

  function showSyncMessage(
    title: string,
    description?: ReactNode,
    options?: { wide?: boolean; noticeKind?: NoticeKind },
  ) {
    const noticeKind = options?.noticeKind ?? inferNoticeKind(title, { hasErrorDetail: Boolean(description) });
    setSyncNotice(
      description
        ? { title, description, wide: options?.wide, noticeKind }
        : { title, wide: options?.wide, noticeKind },
    );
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

  const openStack = useCallback(() => setExpanded(true), []);

  useEffect(() => {
    if (!expanded) return;
    const node = stackTileRef.current;
    if (!node) return;

    const scrollToStack = () => {
      node.scrollIntoView({
        behavior: reduceMotion ? "instant" : "smooth",
        block: "start",
      });
    };

    if (reduceMotion) {
      scrollToStack();
      return;
    }

    const timer = window.setTimeout(scrollToStack, 120);
    return () => window.clearTimeout(timer);
  }, [expanded, reduceMotion]);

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
    if (source !== "upload" || syncing) return;
    void refreshPurchasedPresence(true);
  }, [refreshPurchasedPresence, queueIds.length, source, sheetSaved]);

  function purchasedItemsFor(docId: string): Set<string> {
    return new Set(purchasedItemIdsByDoc[docId] ?? []);
  }

  function quotePurchaseState(quote: QuoteView): "none" | "partial" | "full" {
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

  function resolvedPurchaseBuyerName(company: { buyerName: string } | null): string {
    return company?.buyerName.trim() ?? "";
  }

  function launchFromQuote(quote: QuoteView, ids: string[], qtyMap: Record<string, string>): PoLaunch {
    const picked = new Set(ids);
    const sourceQtyByRowId: Record<string, string> = {};
    for (const line of quote.lines) {
      if (!line.rowId) continue;
      sourceQtyByRowId[line.rowId] = line.quantity.trim() || "1";
    }
    const lines = quote.lines
      .filter((line) => picked.has(line.rowId) && parsePurchaseQty(qtyMap[line.rowId] ?? line.quantity) > 0)
      .map((line) => ({
        id: line.rowId,
        description: purchaseLineDescription(line.name, line.sku, line.spec),
        quantity: qtyMap[line.rowId] ?? line.quantity,
        unit: line.unit,
        unitPrice: line.unitPrice,
        discount: line.discount || "0",
      }));
    return {
      lockLines: true,
      lockSeller: false,
      docDate: purchaseDate,
      includeVat: purchaseIncludeVat,
      billDiscount: lines.length === quote.lines.length ? quote.billDiscount || "0" : "0",
      sellerName: quote.seller === "ไม่ระบุผู้ขาย" ? "" : quote.seller,
      sellerAddress: quote.sellerAddress,
      sellerTaxId: quote.sellerTaxId,
      sellerPhone: quote.sellerPhone,
      sellerEmail: quote.sellerEmail,
      sellerContact: contactPersonOnly(quote.sellerContact),
      driveFileId: quote.driveFileId,
      sourceDocId: quote.docId,
      quoteNumber: quote.docNumber,
      queueId: quote.id,
      sourceLineIds: quote.lines.map((line) => line.rowId).filter(Boolean),
      sourceQtyByRowId,
      purchaseState: quotePurchaseState(quote),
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
    setGroupPurchaseOpen(false);
  }

  function orderSupplier(quote: QuoteView) {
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
    setGroupPurchaseOpen(false);
    void openPo(quote, available, qtyMap);
  }

  function openSaveConfirm(queueIdsScope: string[] | null) {
    setSaveConfirmQueueIds(queueIdsScope);
    const folderHit = pickedFolderId ? driveFolders.find((row) => row.id === pickedFolderId) : undefined;
    setSaveTargetFolderName(folderHit?.name.trim() || "");
    setConfirmSave(true);
  }

  async function spreadsheetReachable(spreadsheetId: string): Promise<boolean> {
    const id = spreadsheetId.trim();
    if (!id) return false;
    const response = await fetch(
      `/api/sheets/history?spreadsheetId=${encodeURIComponent(id)}&view=owner`,
    );
    return response.ok;
  }

  function dropDeadSpreadsheetId(spreadsheetId: string) {
    const id = spreadsheetId.trim();
    if (!id) return;
    forgetSheet(app.accountId, id);
    if (app.spreadsheetId.trim() === id) app.setSpreadsheetId("");
  }

  async function ensureDatabaseSpreadsheetId(): Promise<string | null> {
    const title = DATABASE_SHEET_TITLE;
    const linked = readLinkedSheets(app.accountId);
    const filesResponse = await fetch("/api/sheets/files");
    const filesData = (await filesResponse.json().catch(() => ({}))) as {
      files?: { id: string; title: string }[];
      trashedIds?: string[];
    };
    const trashed = new Set(filesData.trashedIds ?? []);
    const candidate = (id: string | undefined) => Boolean(id?.trim() && !trashed.has(id.trim()));

    const byTitle = linked.find((row) => row.title.trim() === title);
    if (byTitle?.id && candidate(byTitle.id)) {
      if (await spreadsheetReachable(byTitle.id)) return byTitle.id;
      dropDeadSpreadsheetId(byTitle.id);
    } else if (byTitle?.id) {
      dropDeadSpreadsheetId(byTitle.id);
    }

    const adopted = (filesData.files ?? []).find((file) => file.title.trim() === title);
    if (adopted?.id && candidate(adopted.id) && (await spreadsheetReachable(adopted.id))) {
      rememberSheet(app.accountId, { id: adopted.id, title });
      return adopted.id;
    }

    const activeId = app.spreadsheetId.trim();
    if (activeId && candidate(activeId)) {
      const response = await fetch(
        `/api/sheets/history?spreadsheetId=${encodeURIComponent(activeId)}&view=owner`,
      );
      const data = (await response.json().catch(() => ({}))) as { title?: string };
      const activeTitle = data.title?.trim() ?? "";
      if (response.ok && activeTitle === title) {
        rememberSheet(app.accountId, { id: activeId, title });
        return activeId;
      }
      if (!response.ok) dropDeadSpreadsheetId(activeId);
    } else if (activeId) {
      dropDeadSpreadsheetId(activeId);
    }

    const response = await fetch("/api/sheets/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string; spreadsheetId?: string; title?: string };
    if (!response.ok || !data.spreadsheetId) return null;
    const createdTitle = data.title?.trim() || title;
    rememberSheet(app.accountId, { id: data.spreadsheetId, title: createdTitle });
    return data.spreadsheetId;
  }

  async function resolveFolderIdForSave(folderName: string): Promise<string | undefined> {
    const name = folderName.trim();
    if (!name) return undefined;
    const local = driveFolders.find((row) => row.name === name);
    if (local) {
      setPickedFolderId(local.id);
      return local.id;
    }
    const response = await fetch("/api/drive/folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = (await response.json().catch(() => ({}))) as { id?: string; name?: string; error?: string };
    if (!response.ok || !data.id) return undefined;
    const savedName = data.name?.trim() || name;
    setDriveFolders((current) => (current.some((row) => row.id === data.id) ? current : [...current, { id: data.id!, name: savedName }]));
    setPickedFolderId(data.id);
    return data.id;
  }

  async function confirmAndSaveFromDialog(scope: string[] | null) {
    if (savingRef.current || sheetSaved) return;
    if (!app.online) {
      showSyncMessage("ออฟไลน์ บันทึกเมื่อเชื่อมต่อได้");
      return;
    }
    if (!app.signedIn) {
      showSyncMessage("ล็อกอินก่อนบันทึก");
      return;
    }
    const folderName = saveTargetFolderName.trim();
    if (!folderName) return;
    setConfirmSave(false);
    setSaveConfirmQueueIds(null);
    syncScopeRef.current = scope;
    const spreadsheetId = await ensureDatabaseSpreadsheetId();
    if (!spreadsheetId) {
      showSyncMessage("สร้างชีตไม่สำเร็จ");
      syncScopeRef.current = null;
      return;
    }
    app.setSpreadsheetId(spreadsheetId);
    const folderId = await resolveFolderIdForSave(folderName);
    if (!folderId) {
      showSyncMessage("สร้างโฟลเดอร์ไม่สำเร็จ");
      syncScopeRef.current = null;
      return;
    }
    await saveToSheet(spreadsheetId, folderId, scope);
    syncScopeRef.current = null;
  }

  async function ensureSaveFolderId(): Promise<string | undefined> {
    if (pickedFolderId) return pickedFolderId;
    return undefined;
  }

  async function resolveActiveSpreadsheet(): Promise<LinkedSheet | null> {
    const activeId = app.spreadsheetId.trim();
    if (activeId) {
      const local = readLinkedSheets(app.accountId).find((row) => row.id === activeId);
      if (local?.title && local.title !== local.id && !isRetiredBundleLinkedSheet(local.title)) {
        return local;
      }
      const response = await fetch(
        `/api/sheets/history?spreadsheetId=${encodeURIComponent(activeId)}&view=owner`,
      );
      const data = (await response.json().catch(() => ({}))) as { title?: string };
      const title = data.title?.trim() ?? "";
      if (response.ok && title && !isRetiredBundleLinkedSheet(title)) {
        rememberSheet(app.accountId, { id: activeId, title });
        return { id: activeId, title };
      }
      app.setSpreadsheetId("");
    }
    const first = readLinkedSheets(app.accountId)[0];
    if (first) {
      app.setSpreadsheetId(first.id);
      return first;
    }
    return null;
  }

  function pickableSheets(accountId: string, currentId: string): LinkedSheet[] {
    return sheetsForAccount(accountId, currentId).filter((row) => {
      const title = row.title.trim();
      return title && title !== row.id && !isOpaqueSpreadsheetLabel(title);
    });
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
    await resolveActiveSpreadsheet();
    const known = pickableSheets(app.accountId, app.spreadsheetId);
    if (known.length >= 1) {
      setPickedFolderId("");
      setPickedSheetId(app.spreadsheetId || known[0]!.id);
      setPickSheets(known);
      void fetch("/api/drive/folder")
        .then((response) => response.json())
        .then((data: { folders?: { id: string; name: string }[] }) => {
          const rows = data.folders ?? [];
          setDriveFolders(rows);
          void ensureSaveFolderId();
        })
        .catch(() => setDriveFolders([]));
      return;
    }
    const remote = await fetchActiveSpreadsheetTitleNames();
    const taken = remote ?? readLinkedSheets(app.accountId).map((row) => row.title);
    setCreateName(suggestedSheetTitle(taken));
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
      await saveToSheet(data.spreadsheetId, undefined, syncScopeRef.current);
      syncScopeRef.current = null;
    } finally {
      if (!savingRef.current) setSyncing(false);
    }
  }

  async function saveToSheet(
    spreadsheetId: string,
    folderId?: string,
    onlyQueueIds: string[] | null = null,
  ) {
    if (savingRef.current || sheetSaved || !spreadsheetId) return;
    const folder = folderId || (await ensureSaveFolderId());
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
    setSyncTargetIds(onlyQueueIds?.length === 1 ? onlyQueueIds : null);
    syncSmooth.start();
    setSyncNotice(null);
    let ok = 0;
    let failed = 0;
    let unchanged = 0;
    let lastError = "";
    let processed = 0;
    try {
      const pending: QueueRecord[] = [];
      const idsToSave = onlyQueueIds ?? queueIds;
      for (const id of idsToSave) {
        const item = await getQueueItem(id);
        if (!item) continue;
        if (onSheetByQueueId.get(id) === true) continue;
        pending.push(item);
      }
      const total = pending.length;
      const bump = () => {
        const percent = total > 0 ? Math.min(100, Math.round((processed / total) * 100)) : 100;
        syncSmooth.aim(percent);
      };
      if (total === 0) {
        showSyncMessage("บันทึกครบแล้ว");
        return;
      }
      const companies = await ensureCompanies();
      await pushCompaniesToSheet(spreadsheetId, companies);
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
              if (folder) body.set("folderId", folder);
              const uploaded = await fetch("/api/drive/upload", { method: "POST", body });
              const saved = (await uploaded.json().catch(() => ({}))) as { id?: string; url?: string };
              if (!uploaded.ok || !saved.id || !saved.url) driveFailed += 1;
              else {
                driveSaved += 1;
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
      if (skipped.length > 0) {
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
      if (ok > 0 || failed > 0) {
        const headline = `${summary}${driveNote}`;
        if (lastError && failed > 0) {
          setSyncNotice({
            title: headline,
            description: lastError,
            noticeKind: "error",
            wide: true,
          });
        } else {
          showSyncMessage(headline, undefined, {
            noticeKind: inferNoticeKind(headline),
            wide: headline.length > 42,
          });
        }
      }
    } finally {
      savingRef.current = false;
      setSyncing(false);
      setSyncTargetIds(null);
      syncSmooth.clear();
    }
  }

  async function unsyncQuotesFromSheet(ids: string[]) {
    if (unsyncing || !app.signedIn) return;
    const docIds: string[] = [];
    const driveFileIds: string[] = [];
    for (const id of ids) {
      const item = await getQueueItem(id);
      const quote = quotes.find((row) => row.id === id);
      const docId = (item?.draft.docId ?? quote?.docId ?? "").trim();
      if (!docId) continue;
      const onSheet =
        item?.status === "synced" ||
        (sheetDocIds?.has(docId) ?? false) ||
        purchasedDocIds.has(docId);
      if (!onSheet) continue;
      docIds.push(docId);
      const driveId = item?.driveFileId ?? quote?.driveFileId;
      if (driveId) driveFileIds.push(driveId);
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
      let data: { error?: string; removed?: number } = {};
      let sheetRemoved = 0;
      let sheetUnreachable = false;
      if (app.spreadsheetId) {
        const response = await fetch("/api/sheets/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ spreadsheetId: app.spreadsheetId, docIds }),
        });
        data = (await response.json().catch(() => ({}))) as { error?: string; removed?: number };
        if (!response.ok) {
          if (response.status !== 404 && response.status !== 502) {
            showSyncMessage(data.error ?? "ยกเลิกการบันทึกไม่สำเร็จ");
            return;
          }
          sheetUnreachable = true;
        } else {
          sheetRemoved = data.removed ?? 0;
        }
      } else {
        sheetUnreachable = true;
      }
      const alreadyGone = sheetUnreachable || sheetRemoved === 0;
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
      const count = sheetRemoved;
      showSyncMessage(
        sheetUnreachable
          ? driveNote
            ? `เข้าชีตไม่ได้ — เคลียร์สถานะในหน้านี้แล้ว (${driveNote})`
            : "เข้าชีตไม่ได้ — เคลียร์สถานะในหน้านี้แล้ว"
          : alreadyGone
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
          <LucideGlyph icon={UiIcons.addFiles} size={17} />
        </GlassHintIconButton>
      ) : (
        <GlassHintIconButton
          hint="เพิ่มรายการเทียบ"
          ariaLabel="เพิ่มรายการเทียบ"
          onClick={() => onOpenQuickCompare?.()}
        >
          <LucideGlyph icon={UiIcons.addCompareRow} size={17} />
        </GlassHintIconButton>
      )}
      <GlassHintIconButton
        hint="สร้างใบ PO ทั้งกลุ่ม"
        ariaLabel="สร้างใบ PO ทั้งกลุ่ม"
        disabled={syncing || quotes.length === 0}
        onClick={() => {
          setPurchaseDate(todayIsoDate());
          setGroupPurchaseOpen(true);
        }}
      >
        <LucideGlyph icon={UiIcons.docPo} size={17} />
      </GlassHintIconButton>
      {source === "upload" ? (
        <ImportStackSheetSyncButton
          syncing={syncing}
          sheetSaved={sheetSaved}
          syncPercent={syncing ? syncSmooth.display : null}
          onClick={() => openSaveConfirm(null)}
        />
      ) : null}
      {source === "upload" && (sheetSaved || unsyncing) ? (
        <ImportStackSheetUnsyncButton
          unsyncing={unsyncing}
          unsyncPercent={unsyncing ? unsyncSmooth.display : null}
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
        <LucideGlyph icon={UiIcons.trash} size={17} className="text-[var(--color-destructive)]" />
      </GlassHintIconButton>
      {expanded ? (
        <GlassHintIconButton hint="หุบแผง" ariaLabel="หุบแผง" onClick={() => setExpanded(false)}>
          <LucideGlyph icon={UiIcons.chevronUp} size={20} />
        </GlassHintIconButton>
      ) : (
        <GlassHintIconButton hint="แสดงแผง" ariaLabel="แสดงแผง" onClick={() => openStack()}>
          <LucideGlyph icon={UiIcons.chevronDown} size={20} />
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
      ref={stackTileRef}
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
          openStack();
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
              const thumbSyncing =
                source === "upload" &&
                syncing &&
                (syncTargetIds == null ? !sheetSynced : syncTargetIds.includes(quote.id));
              const thumbUnsyncing =
                unsyncing &&
                (unsyncTargetIds == null ? sheetSynced : unsyncTargetIds.includes(quote.id));
              return (
                <div key={quote.id} className="flex w-[9.5rem] shrink-0 flex-col overflow-visible sm:w-[10.25rem]">
                  <ImportQuoteDocumentPreview
                    blob={quote.blob}
                    mimeType={quote.mimeType}
                    fileName={quote.fileName}
                    cacheKey={quote.id}
                    className="aspect-[3/4] min-h-[11.5rem] w-full"
                    sheetLabel={syncSheetLabel}
                    folderLabel={syncFolderLabel}
                    sheetSynced={sheetSynced}
                    onUnsync={
                      sheetSynced ? () => void unsyncQuotesFromSheet([quote.id]) : undefined
                    }
                    unsyncing={thumbUnsyncing}
                    unsyncPercent={thumbUnsyncing ? unsyncSmooth.display : null}
                    onRemove={source === "upload" ? () => void removeQuote(quote.id) : undefined}
                    onSync={source === "upload" ? () => openSaveConfirm([quote.id]) : undefined}
                    syncing={thumbSyncing}
                    syncPercent={thumbSyncing ? syncSmooth.display : null}
                    syncDisabled={source === "upload" && syncing}
                    purchase={{
                      state: quotePurchaseState(quote),
                      disabled: syncing,
                      onClick: () => orderSupplier(quote),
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
                      icon={UiIcons.chevronDown}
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
        setCreateOpen(false);
      }}
      onConfirm={() => void createThenSync()}
    />

    <DismissibleOverlay
      open={groupPurchaseOpen}
      onDismiss={() => {
        if (!syncing) setGroupPurchaseOpen(false);
      }}
      contentClassName="mx-auto w-full max-w-[min(28rem,calc(100%-0.5rem))]"
    >
      <div role="dialog" aria-modal="true" aria-label="สร้างใบ PO ทั้งกลุ่ม" className="glass-card space-y-4 rounded-3xl p-4 sm:p-5">
        <h2 className="font-normal">สร้างใบ PO ทั้งกลุ่ม?</h2>
        <p className="text-sm text-muted">แยกตามซัพพลายเออร์ สร้างใบ PO ให้แต่ละราย</p>
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--glass-fill-subtle)] px-3 py-2">
          <div className="flex items-center gap-3 text-sm text-ink">
            <span className="shrink-0">วันที่สั่งซื้อ</span>
            <ThaiDateInput compact value={purchaseDate} onChange={setPurchaseDate} disabled={syncing} />
          </div>
          <button
            type="button"
            aria-pressed={purchaseIncludeVat}
            disabled={syncing}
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
                <Button
                  type="button"
                  variant="primary"
                  className="min-h-11 w-full"
                  disabled={syncing || state === "full" || remaining.length === 0}
                  onClick={() => orderSupplier(quote)}
                >
                  สร้างใบ PO
                </Button>
              </li>
            );
          })}
        </ul>
        <Button
          type="button"
          variant="cancel"
          className="min-h-11 w-full"
          disabled={syncing}
          onClick={() => setGroupPurchaseOpen(false)}
        >
          ปิด
        </Button>
      </div>
    </DismissibleOverlay>

    <DismissibleOverlay
      open={pickSheets != null}
      onDismiss={() => {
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
                  className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl border px-3 text-start text-sm touch-manipulation ${focusRing} ${current ? "border-[rgba(0,88,168,0.32)] bg-[var(--pastel-mint)] text-ink" : "border-[var(--line)] bg-white"}`}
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
                      className={`flex min-h-11 w-full items-center rounded-2xl border px-3 text-start text-sm touch-manipulation ${focusRing} ${current ? "border-[rgba(0,88,168,0.32)] bg-[var(--pastel-mint)] text-ink" : "border-[var(--line)] bg-white"}`}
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
              setPickSheets(null);
              app.setSpreadsheetId(sheetId);
              const scope = syncScopeRef.current;
              syncScopeRef.current = null;
              void (async () => {
                const folderId = pickedFolderId || (await ensureSaveFolderId());
                await saveToSheet(sheetId, folderId, scope);
              })();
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
        duplicateNames.length > 0 ? (
          <div className="space-y-2 text-start">
            <SyncTargetSummary sheetName={syncSheetLabel} folderName={syncFolderLabel} />
            <p className="text-sm text-muted">
              ข้ามเพราะข้อมูลในใบเหมือนเดิมทุกอย่าง: {duplicateNames.join(", ")}
            </p>
          </div>
        ) : (
          <SyncTargetSummary sheetName={syncSheetLabel} folderName={syncFolderLabel}>
            <p className="text-sm text-muted">ข้อมูลเหมือนเดิม จึงไม่บันทึกอีกครั้ง</p>
          </SyncTargetSummary>
        )
      }
      descriptionClassName="w-full max-w-none"
      wide
      confirmLabel="รับทราบ"
      tone="notice"
      noticeKind="warn"
    />

    <ConfirmDialog
      open={confirmSave}
      onDismiss={() => {
        setConfirmSave(false);
        setSaveConfirmQueueIds(null);
      }}
      title={saveConfirmQueueIds?.length === 1 ? "บันทึกใบนี้?" : "บันทึกชุดนี้?"}
      description={
        <div className="sync-target-summary w-full space-y-3 text-start">
          <p className="text-sm leading-snug">
            <span className="text-muted">ชีต </span>
            <span className="text-ink">{DATABASE_SHEET_TITLE}</span>
          </p>
          <Field label="ชื่อโฟลเดอร์ Drive">
            <TextInput
              value={saveTargetFolderName}
              onChange={(event) => setSaveTargetFolderName(event.target.value)}
              autoComplete="off"
            />
          </Field>
          <p className="border-t border-[var(--line)] pt-2.5 text-sm text-muted">
            บันทึกเอกสาร คู่ค้า และรายการลงชีต {DATABASE_SHEET_TITLE} ทุกแท็บที่เกี่ยวข้อง
            ไฟล์ต้นฉบับไปโฟลเดอร์ที่ตั้งชื่อ — ไฟล์เกิน 4 MB บันทึกไม่ได้
          </p>
        </div>
      }
      descriptionClassName="w-full max-w-none"
      wide
      confirmLabel="บันทึก"
      tone="neutral"
      intent="save"
      confirmDisabled={!saveTargetFolderName.trim() || syncing}
      pending={syncing}
      onConfirm={() => {
        void confirmAndSaveFromDialog(saveConfirmQueueIds);
      }}
    />

    <ConfirmDialog
      open={confirmUnsync}
      onDismiss={() => setConfirmUnsync(false)}
      title="ยกเลิกการบันทึกชุดนี้?"
      description={
        <SyncTargetSummary sheetName={syncSheetLabel} folderName={syncFolderLabel}>
          <p className="text-sm text-muted">
            ใบเสนอราคา การซื้อ ใบ PO ในชีต และโฟลเดอร์ Drive ที่เกี่ยวข้องหายไป ไฟล์ในกลุ่มนำเข้ายังอยู่
          </p>
        </SyncTargetSummary>
      }
      descriptionClassName="w-full max-w-none"
      wide
      intent="unsync"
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
      description={
        source === "upload" && sheetSaved ? (
          <SyncTargetSummary sheetName={syncSheetLabel} folderName={syncFolderLabel}>
            <p className="text-sm text-muted">เอาการ์ดออกจากหน้านี้ ข้อมูลในชีตไม่เปลี่ยน</p>
          </SyncTargetSummary>
        ) : undefined
      }
      descriptionClassName={source === "upload" && sheetSaved ? "w-full max-w-none" : undefined}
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
      wide={syncNotice?.wide}
      noticeKind={syncNotice?.noticeKind ?? "info"}
      confirmLabel="รับทราบ"
      tone="notice"
    />
    <PoEditor
      launch={poLaunch}
      onClose={() => setPoLaunch(null)}
      onOrdered={() => void refreshPurchasedPresence(true)}
    />
    </>
  );
}
