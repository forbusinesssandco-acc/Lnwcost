"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useMemo, useState, type SyntheticEvent } from "react";
import { ImportQuoteDocumentPreview } from "@/components/import-quote-document-preview";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { BentoTile, focusRing } from "@/components/ui";
import { draftToPricing } from "@/lib/draft";
import { getQueueItem, type QueueRecord } from "@/lib/offline/db";
import { priceBill } from "@/lib/pricing-engine";
import { formatBaht } from "@/utils/format";

type QuoteView = {
  id: string;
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
    seller: item.draft.supplierName.trim() || item.fileName || "ไม่พบชื่อผู้ขาย",
    docNumber: item.draft.docNumber.trim(),
    note: item.draft.note,
    fileName: item.fileName,
    mimeType: item.mimeType,
    blob: item.blob,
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

function scrollDetailsIntoView(event: SyntheticEvent<HTMLDetailsElement>) {
  const node = event.currentTarget;
  if (!node.open) return;
  requestAnimationFrame(() => {
    node.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

function RankBadge({ place, of }: { place: number; of: number }) {
  const best = place === 1 && of > 1;
  return (
    <span className="glass-chip inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border border-line px-2.5 text-xs">
      <span className={`status-dot size-2 shrink-0 rounded-full ${best ? "bg-emerald" : "bg-muted"}`} aria-hidden />
      <span className="truncate">{best ? "ถูกสุดในกลุ่ม" : `อันดับ ${place}/${of}`}</span>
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
        {quote.docNumber ? `เลขที่ ${quote.docNumber}` : quote.fileName}
      </p>
      <table className="w-full min-w-[36rem] border-collapse text-sm [&_td]:align-top [&_th]:align-top">
        <caption className="sr-only">
          รายการ {quote.seller}
          {quote.docNumber ? ` เลขที่ ${quote.docNumber}` : ""}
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

export function HomeImportStack({ queueIds, onClear }: { queueIds: string[]; onClear: () => void }) {
  const [quotes, setQuotes] = useState<QuoteView[]>([]);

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
  }, [queueIds]);

  const ranks = useMemo(() => {
    const ranked = quotes
      .filter((quote) => quote.total > 0)
      .map((quote) => quote.total)
      .sort((a, b) => a - b);
    return new Map(
      quotes.map((quote) => {
        if (quote.total <= 0) return [quote.id, null] as const;
        const place = ranked.findIndex((total) => total === quote.total) + 1;
        return [quote.id, { place, of: ranked.length }] as const;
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

  if (queueIds.length === 0) return null;

  return (
    <BentoTile span="bento-span-6" className="space-y-4 p-3 md:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="flex items-center gap-2 text-sm text-muted">
          <LucideGlyph icon={UiIcons.review} size={18} />
          ผลการนำเข้า ({queueIds.length}) · {sellerGroups.length} ผู้ขาย
        </p>
        <button type="button" className="min-h-11 text-sm text-muted underline-offset-2 hover:underline" onClick={onClear}>
          ปิดแผงนี้
        </button>
      </div>

      <div className="glass-chip overflow-hidden rounded-2xl border border-line">
        <div className="overflow-x-auto p-3 md:p-4">
          <div className="flex flex-nowrap items-stretch gap-4">
            {quotes.map((quote) => {
              const rank = ranks.get(quote.id) ?? null;
              return (
                <div key={quote.id} className="flex w-[10.5rem] shrink-0 flex-col sm:w-[11.25rem]">
                  <ImportQuoteDocumentPreview
                    blob={quote.blob}
                    mimeType={quote.mimeType}
                    fileName={quote.fileName}
                    cacheKey={quote.id}
                    className="aspect-[3/4] min-h-[11.5rem] w-full"
                  />
                  <div className="mt-2 flex min-h-[6.75rem] flex-1 flex-col gap-1.5">
                    <p className="line-clamp-2 min-h-[2.75rem] text-sm leading-snug">{quote.seller}</p>
                    <p className="num text-sm tracking-tight">{quote.total > 0 ? `${quote.totalLabel} บาท` : "—"}</p>
                    <div className="mt-auto min-h-9">
                      {rank ? (
                        <RankBadge place={rank.place} of={rank.of} />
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
        {sellerGroups.map((group, index) => (
          <details
            key={group.seller}
            className="scroll-mt-24 border-t border-line open:[&_summary_.import-lines-chevron]:rotate-180"
            id={index === 0 ? "home-import-lines" : undefined}
            onToggle={scrollDetailsIntoView}
          >
            <summary
              className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm text-muted marker:content-none md:px-4 ${focusRing}`}
            >
              <span className="flex min-w-0 items-center gap-2 text-ink">
                <LucideGlyph
                  icon={ChevronDown}
                  size={20}
                  className="import-lines-chevron shrink-0 transition-transform"
                />
                <span className="truncate">{group.seller}</span>
              </span>
              <span className="shrink-0">
                {group.quotes.length} ใบ · {group.quotes.reduce((n, q) => n + q.lines.length, 0)} รายการ
              </span>
            </summary>
            <div className="divide-y divide-line/60 border-t border-line/50">
              {group.quotes.map((quote) => (
                <QuoteLinesTable key={quote.id} quote={quote} />
              ))}
            </div>
          </details>
        ))}
      </div>
      {lineCount === 0 && quotes.length > 0 ? (
        <p className="text-sm text-muted">ยังไม่มีรายการที่อ่านได้ — แตะขยายตัวอย่างเอกสารหรือกรอกในคิว</p>
      ) : null}
    </BentoTile>
  );
}
