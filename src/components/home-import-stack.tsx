"use client";

import { AnimatePresence, useReducedMotion } from "framer-motion";
import { lnwSpringLayout, motion } from "@/components/motion-provider";
import { ChevronDown, CloudOff, Minus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type SyntheticEvent } from "react";
import { useApp } from "@/components/app-state";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { ImportQuoteDocumentPreview } from "@/components/import-quote-document-preview";
import { LucideGlyph, UiIcons } from "@/components/icons";
import {
  BentoTile,
  Button,
  EditableGroupNameInput,
  editableGroupNameFieldClass,
  focusRing,
  GlassHintIconButton,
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
import type { HomeImportStackSource } from "@/lib/home-import-session";
import { formatBaht } from "@/utils/format";

const SHEET_PRESENCE_GRACE_MS = 20_000;

async function fetchSheetDocIds(spreadsheetId: string): Promise<Set<string> | null> {
  const response = await fetch(`/api/sheets/history?spreadsheetId=${encodeURIComponent(spreadsheetId)}`);
  const data = (await response.json().catch(() => ({}))) as { quotes?: { docId: string }[] };
  if (!response.ok) return null;
  return new Set((data.quotes ?? []).map((row) => row.docId).filter(Boolean));
}

type QuoteView = {
  id: string;
  docId: string;
  seller: string;
  docNumber: string;
  note: string;
  fileName: string;
  mimeType: string;
  blob?: Blob;
  lines: { name: string; quantity: string; unit: string; lineAmount: string; unitPrice: string }[];
  total: number;
  totalLabel: string;
};

type SellerGroup = {
  seller: string;
  quotes: QuoteView[];
};

function toView(item: QueueRecord): QuoteView {
  const pricing = priceBill(draftToPricing(item.draft));
  return {
    id: item.id,
    docId: item.draft.docId,
    seller: item.draft.supplierName.trim() || item.fileName || "ไม่พบชื่อผู้ขาย",
    docNumber: item.draft.docNumber.trim(),
    note: item.draft.note,
    fileName: item.fileName,
    mimeType: item.mimeType,
    blob: queuePreviewBlob(item),
    lines: pricing.lines.map((line) => ({
      name: line.name,
      quantity: line.originalQuantity,
      unit: line.originalUnit,
      lineAmount: formatBaht(line.lineAmount),
      unitPrice: formatBaht(line.effectiveUnitPrice),
    })),
    total: Number.parseFloat(pricing.calculatedTotal) || 0,
    totalLabel: formatBaht(pricing.calculatedTotal),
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

function formatSavePctVsSecond(best: number, second: number): string | null {
  if (!(second > best)) return null;
  const pct = ((second - best) / second) * 100;
  return pct.toFixed(2).replace(/\.?0+$/, "");
}

function RankBadge({
  place,
  of,
  savePctVsSecond,
}: {
  place: number;
  of: number;
  savePctVsSecond?: string | null;
}) {
  const multi = of > 1;
  const best = place === 1 && multi;
  const above = multi && place > 1;
  const toneClass = best ? "qc-readout--best" : above ? "qc-readout--above" : "";
  const surfaceClass = best
    ? "tone-surface tone-surface--positive"
    : above
      ? "tone-surface tone-surface--danger"
      : "";
  return (
    <span
      className={`qc-readout-field flex min-h-8 w-full items-center justify-center gap-1 rounded-2xl px-2.5 py-1 text-center text-xs leading-snug whitespace-nowrap ${surfaceClass} ${toneClass || "glass-chip text-ink"}`}
    >
      {best ? (
        savePctVsSecond ? (
          <>
            <span>ถูกสุด</span>
            <span className="num">Save {savePctVsSecond}%</span>
          </>
        ) : (
          "ถูกสุด"
        )
      ) : (
        `อันดับ ${place}/${of}`
      )}
    </span>
  );
}

function QuoteLinesTable({ quote }: { quote: QuoteView }) {
  if (quote.lines.length === 0) {
    return <p className="px-3 py-2 text-sm text-muted">{quote.note || "ยังไม่มีรายการในใบนี้"}</p>;
  }
  return (
    <div className="overflow-x-auto">
      <p className="border-b border-line/50 px-3 py-2 text-sm text-muted">
        {quote.docNumber ? `เลขที่ใบเสนอราคา ${quote.docNumber}` : quote.fileName}
      </p>
      <table className="w-full min-w-[36rem] border-collapse text-sm [&_td]:align-top [&_th]:align-top">
        <caption className="sr-only">
          รายการ {quote.seller}
          {quote.docNumber ? ` เลขที่ใบเสนอราคา ${quote.docNumber}` : ""}
        </caption>
        <thead>
          <tr className="border-b border-line text-muted">
            <th scope="col" className="num w-11 px-3 py-2 text-left">
              #
            </th>
            <th scope="col" className="min-w-[14rem] px-3 py-2 text-left">
              รายการ
            </th>
            <th scope="col" className="num w-[6.5rem] px-3 py-2 text-right">
              จำนวน
            </th>
            <th scope="col" className="num w-[7.5rem] px-3 py-2 text-right">
              ราคา/หน่วย
            </th>
            <th scope="col" className="num w-[7.5rem] px-3 py-2 text-right">
              รวม
            </th>
          </tr>
        </thead>
        <tbody>
          {quote.lines.map((line, index) => (
            <tr key={`${quote.id}-line-${index}`} className="border-b border-line/50 last:border-b-0 odd:bg-white/25">
              <td className="num px-3 py-2 text-muted">{index + 1}</td>
              <td className="px-3 py-2 leading-snug">{line.name}</td>
              <td className="num px-3 py-2 text-right text-ink">
                {line.quantity}
                <span className="text-muted"> {line.unit}</span>
              </td>
              <td className="num px-3 py-2 text-right">{line.unitPrice}</td>
              <td className="num px-3 py-2 text-right">{line.lineAmount}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-line bg-white/35">
            <td colSpan={3} className="px-3 py-2 text-muted">
              รวมภาษีมูลค่าเพิ่ม 7%
            </td>
            <td colSpan={2} className="num px-3 py-2 text-right">
              {quote.total > 0 ? `${quote.totalLabel} บาท` : "—"}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function stackSourceIcon(source: HomeImportStackSource) {
  return source === "quick-compare" ? UiIcons.chart : UiIcons.recordBill;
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
          ? "บันทึกลงชีตแล้ว"
          : "บันทึกลง Google Sheet";
  const ariaLabel =
    syncing && syncPercent != null
      ? `กำลังบันทึก ${syncPercent} เปอร์เซ็นต์`
      : sheetSaved
        ? "บันทึกลงชีตแล้ว"
        : "บันทึกลง Google Sheet";
  const showWaves = syncing && !reduceMotion;
  const iconTone = syncing
    ? "text-[var(--emerald-ink-sync)]"
    : sheetSaved
      ? "text-[var(--emerald-ink-sync)]"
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
  const [confirmUnsync, setConfirmUnsync] = useState(false);
  const [unsyncing, setUnsyncing] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncPercent, setSyncPercent] = useState<number | null>(null);
  const [sheetDocIds, setSheetDocIds] = useState<Set<string> | null>(null);
  const syncedAtRef = useRef<Map<string, number>>(new Map());
  const [syncNote, setSyncNote] = useState("");
  const prevQueueLen = useRef(queueIds.length);
  const confirmTitleId = useId();
  const reduceMotion = useReducedMotion();
  const stackPanelId = "home-import-stack-panel";
  const syncNoteTitleId = useId();
  const groupNameInputRef = useRef<HTMLInputElement>(null);
  const [groupNameDraft, setGroupNameDraft] = useState(groupName);
  const [groupNameEditing, setGroupNameEditing] = useState(false);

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

  const ranks = useMemo(() => {
    const ranked = quotes
      .filter((quote) => quote.total > 0)
      .map((quote) => quote.total)
      .sort((a, b) => a - b);
    const distinctTotals = [...new Set(ranked)].sort((a, b) => a - b);
    const bestTotal = distinctTotals[0];
    const secondTotal = distinctTotals[1];
    const savePctVsSecond =
      bestTotal != null && secondTotal != null ? formatSavePctVsSecond(bestTotal, secondTotal) : null;
    return new Map(
      quotes.map((quote) => {
        if (quote.total <= 0) return [quote.id, null] as const;
        const place = ranked.findIndex((total) => total === quote.total) + 1;
        return [
          quote.id,
          {
            place,
            of: ranked.length,
            savePctVsSecond: place === 1 && quote.total === bestTotal ? savePctVsSecond : null,
          },
        ] as const;
      }),
    );
  }, [quotes]);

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

  const refreshSheetPresence = useCallback(async () => {
    if (!app.signedIn || !app.spreadsheetId) {
      setSheetDocIds(null);
      return;
    }
    const remote = await fetchSheetDocIds(app.spreadsheetId);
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
    if (sheetDocIds === null) return map;
    for (const id of queueIds) {
      const item = app.items.find((row) => row.id === id);
      map.set(id, item ? sheetDocIds.has(item.draft.docId) : false);
    }
    return map;
  }, [app.items, queueIds, sheetDocIds]);

  const sheetSaved = useMemo(() => {
    if (queueIds.length === 0 || sheetDocIds === null) return false;
    return queueIds.every((id) => onSheetByQueueId.get(id) === true);
  }, [onSheetByQueueId, queueIds, sheetDocIds]);

  async function saveToSheet() {
    if (sheetSaved) return;
    if (!app.online) {
      setSyncNote("ออฟไลน์ บันทึกเมื่อเชื่อมต่อได้");
      return;
    }
    if (!app.signedIn || !app.spreadsheetId) {
      setSyncNote("ล็อกอินและเชื่อมชีตก่อน ถึงจะบันทึกลง Google Sheet");
      return;
    }
    setSyncing(true);
    setSyncPercent(0);
    setSyncNote("");
    const total = queueIds.length;
    let ok = 0;
    let failed = 0;
    let lastError = "";
    let processed = 0;
    try {
      for (const id of queueIds) {
        const item = await getQueueItem(id);
        if (!item) continue;
        const response = await fetch("/api/sheets/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ spreadsheetId: app.spreadsheetId, draft: item.draft }),
        });
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        await putQueueItem({
          ...item,
          status: response.ok ? "synced" : "failed",
          blob: item.blob,
          previewBlob: item.previewBlob ?? item.blob,
          error: data.error,
          updatedAt: new Date().toISOString(),
        });
        if (response.ok) {
          ok += 1;
          syncedAtRef.current.set(item.draft.docId, Date.now());
          setSheetDocIds((prev) => {
            const next = new Set(prev ?? []);
            next.add(item.draft.docId);
            return next;
          });
        } else {
          failed += 1;
          if (data.error) lastError = data.error;
        }
        processed += 1;
        setSyncPercent(total > 0 ? Math.min(100, Math.round((processed / total) * 100)) : 100);
      }
      await app.refreshQueue();
      await refreshSheetPresence();
      const summary =
        failed === 0
          ? `บันทึกลงชีตแล้ว ${ok} ใบ`
          : `บันทึกได้ ${ok} ใบ · ไม่สำเร็จ ${failed} ใบ`;
      setSyncNote(lastError && failed > 0 ? `${summary} — ${lastError}` : summary);
    } finally {
      setSyncing(false);
      setSyncPercent(null);
    }
  }

  async function unsyncGroupFromSheet() {
    if (!app.signedIn || !app.spreadsheetId || sheetDocIds === null) return;
    const docIds: string[] = [];
    for (const id of queueIds) {
      const item = await getQueueItem(id);
      if (!item) continue;
      if (!sheetDocIds.has(item.draft.docId)) continue;
      docIds.push(item.draft.docId);
    }
    if (docIds.length === 0) {
      setSyncNote("ชุดนี้ยังไม่อยู่ในชีต");
      return;
    }
    setUnsyncing(true);
    try {
      const response = await fetch("/api/sheets/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spreadsheetId: app.spreadsheetId, docIds }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; removed?: number };
      if (!response.ok) {
        setSyncNote(data.error ?? "ยกเลิกการซิงก์ไม่สำเร็จ");
        return;
      }
      for (const id of queueIds) {
        const item = await getQueueItem(id);
        if (!item || !docIds.includes(item.draft.docId)) continue;
        syncedAtRef.current.delete(item.draft.docId);
        await putQueueItem({
          ...item,
          status: "queued",
          error: undefined,
          updatedAt: new Date().toISOString(),
        });
      }
      setSheetDocIds((prev) => {
        if (!prev) return prev;
        const next = new Set(prev);
        for (const docId of docIds) next.delete(docId);
        return next;
      });
      await app.refreshQueue();
      await refreshSheetPresence();
      setSyncNote(`นำข้อมูลออกจากชีตแล้ว ${data.removed ?? docIds.length} ใบ`);
    } finally {
      setUnsyncing(false);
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
      {source === "upload" && sheetSaved ? (
        <GlassHintIconButton
          hint="ยกเลิกการซิงก์ชุดนี้"
          ariaLabel="ยกเลิกการซิงก์ชุดนี้"
          className="glass-btn-danger"
          disabled={unsyncing || syncing}
          onClick={() => setConfirmUnsync(true)}
        >
          <LucideGlyph icon={CloudOff} size={17} className="text-[var(--color-destructive)]" />
        </GlassHintIconButton>
      ) : null}
      {source === "upload" ? (
        <ImportStackSheetSyncButton
          syncing={syncing}
          sheetSaved={sheetSaved}
          syncPercent={syncPercent}
          onClick={() => void saveToSheet()}
        />
      ) : null}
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
          <div className="home-import-documents flex flex-nowrap items-stretch gap-4 overflow-x-auto scroll-mt-24 p-3 pb-4 md:p-4 md:pb-5">
            {quotes.map((quote) => {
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
                    {quote.total > 0 ? `${quote.totalLabel} บาท` : "—"}
                  </p>
                  <div className="mt-auto min-h-9 w-full pt-2">
                    {rank ? (
                      <RankBadge place={rank.place} of={rank.of} savePctVsSecond={rank.savePctVsSecond} />
                    ) : quote.total <= 0 ? (
                      <span className="text-xs text-muted">ยังไม่มียอด</span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
        <div className="home-import-documents lnw-scrollbar-h overflow-x-auto scroll-mt-24 p-3 pb-4 md:p-4 md:pb-5">
          <div className="flex flex-nowrap items-stretch gap-4">
            {quotes.map((quote) => {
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
                    onRemove={() => setConfirmRemoveId(quote.id)}
                  />
                  <div className="mt-2 flex min-h-[6.75rem] flex-1 flex-col gap-1.5">
                    <p className="line-clamp-2 min-h-[2.75rem] text-sm leading-snug">{quote.seller}</p>
                    <p className="num w-full text-center text-sm tracking-tight">
                      {quote.total > 0 ? `${quote.totalLabel} บาท` : "—"}
                    </p>
                    <div className="mt-auto min-h-9 w-full">
                      {rank ? (
                        <RankBadge place={rank.place} of={rank.of} savePctVsSecond={rank.savePctVsSecond} />
                      ) : quote.total <= 0 ? (
                        <span className="text-xs text-muted">ยังไม่มียอด</span>
                      ) : (
                        <span className="inline-block min-h-8" aria-hidden />
                      )}
                    </div>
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
                className="home-import-seller overflow-hidden rounded-2xl open:[&_summary_.import-lines-chevron]:rotate-180"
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
                  <span className="shrink-0 text-muted">
                    {group.quotes.length} ใบ · {group.quotes.reduce((n, q) => n + q.lines.length, 0)} รายการ
                  </span>
                </summary>
                <div className="divide-y divide-line/60 border-t border-line/40 bg-white/25">
                  {group.quotes.map((quote) => (
                    <QuoteLinesTable key={quote.id} quote={quote} />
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

    <DismissibleOverlay
      open={confirmRemoveId !== null}
      onDismiss={() => setConfirmRemoveId(null)}
      contentClassName="w-fit max-w-[calc(100%-0.5rem)]"
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${confirmTitleId}-file`}
        className="glass-card flex w-fit flex-col items-center gap-3 rounded-3xl p-4 text-center sm:gap-4 sm:p-5"
      >
        <h2 id={`${confirmTitleId}-file`} className="w-full text-base whitespace-nowrap">
          ลบไฟล์นี้?
        </h2>
        <div className="flex w-full items-center justify-center gap-2">
          <Button type="button" variant="quiet" className="min-h-11" onClick={() => setConfirmRemoveId(null)}>
            ยกเลิก
          </Button>
          <Button
            type="button"
            variant="danger"
            className="min-h-11"
            onClick={() => {
              const id = confirmRemoveId;
              setConfirmRemoveId(null);
              if (id) void removeQuote(id);
            }}
          >
            ลบ
          </Button>
        </div>
      </div>
    </DismissibleOverlay>

    <DismissibleOverlay open={confirmUnsync} onDismiss={() => setConfirmUnsync(false)} contentClassName="w-fit max-w-[calc(100%-0.5rem)]">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${confirmTitleId}-unsync`}
        className="glass-card flex w-fit max-w-[20rem] flex-col items-center gap-3 rounded-3xl p-4 text-center sm:gap-4 sm:p-5"
      >
        <h2 id={`${confirmTitleId}-unsync`} className="w-full text-base">
          ยกเลิกการซิงก์ชุดนี้?
        </h2>
        <p className="text-sm text-muted">ลบกลุ่มนี้ออกจาก Google Sheet ไฟล์ในหน้านี้ยังอยู่</p>
        <div className="flex w-full items-center justify-center gap-2">
          <Button type="button" variant="quiet" className="min-h-11" onClick={() => setConfirmUnsync(false)}>
            ไม่ลบ
          </Button>
          <Button
            type="button"
            variant="danger"
            className="min-h-11"
            disabled={unsyncing}
            onClick={() => {
              setConfirmUnsync(false);
              void unsyncGroupFromSheet();
            }}
          >
            ลบจากชีต
          </Button>
        </div>
      </div>
    </DismissibleOverlay>

    <DismissibleOverlay open={confirmDismiss} onDismiss={() => setConfirmDismiss(false)} contentClassName="w-fit max-w-[calc(100%-0.5rem)]">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={confirmTitleId}
        className="glass-card flex w-fit flex-col items-center gap-3 rounded-3xl p-4 text-center sm:gap-4 sm:p-5"
      >
        <h2 id={confirmTitleId} className="w-full text-base whitespace-nowrap">
          {source === "upload" && sheetSaved ? "นำกลุ่มออกจากหน้าหลัก?" : "ลบรายการนำเข้า?"}
        </h2>
        {source === "upload" && sheetSaved ? (
          <p className="max-w-[18rem] text-sm text-muted">ชีตยังเหมือนเดิม เอาแค่การ์ดนี้ออกจากหน้า</p>
        ) : null}
        <div className="flex w-full items-center justify-center gap-2">
          <Button type="button" variant="quiet" className="min-h-11" onClick={() => setConfirmDismiss(false)}>
            ยกเลิก
          </Button>
          <Button
            type="button"
            variant={source === "upload" && sheetSaved ? "quiet" : "danger"}
            className="min-h-11"
            onClick={() => {
              setConfirmDismiss(false);
              onDismiss();
            }}
          >
            {source === "upload" && sheetSaved ? "นำออก" : "ลบ"}
          </Button>
        </div>
      </div>
    </DismissibleOverlay>

    <DismissibleOverlay open={Boolean(syncNote)} onDismiss={() => setSyncNote("")} contentClassName="w-fit max-w-[min(24rem,calc(100%-0.5rem))]">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={syncNoteTitleId}
        className="glass-card flex w-fit max-w-full flex-col items-center gap-3 rounded-3xl p-4 text-center sm:gap-4 sm:p-5"
      >
        <h2 id={syncNoteTitleId} className="text-base text-balance">
          {syncNote}
        </h2>
        <Button type="button" variant="confirm" className="min-h-11" onClick={() => setSyncNote("")}>
          รับทราบ
        </Button>
      </div>
    </DismissibleOverlay>
    </>
  );
}
