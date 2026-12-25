"use client";

import { useEffect, useState } from "react";
import { UNKNOWN_SUPPLIER_LABEL } from "@/constants/supplier-display";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { UiIcons } from "@/components/icons";
import { StatusNoticeBanner } from "@/components/status-notice-banner";
import { EmptyState, PageHeader, PrimaryCtaLink } from "@/components/ui";
import { inferNoticeKind } from "@/lib/notice-kind";
import { formatDisplayDate } from "@/lib/dates";
import { cachedClientFetch } from "@/lib/sheets/client-fetch-cache";
import { formatBaht } from "@/utils/format";

interface QuoteRow {
  docId: string;
  supplierName: string;
  docType: string;
  docDate: string;
  statedTotal: string;
  calculatedTotal: string;
  totalsMatch: string;
}

export function HistoryScreen() {
  const sheets = useGoogleSheets();
  const [quotes, setQuotes] = useState<QuoteRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!sheets.signedIn || !sheets.spreadsheetId) return;
    let cancelled = false;
    queueMicrotask(() => setLoading(true));
    void cachedClientFetch(`sheet:${sheets.spreadsheetId}:history`, async () => {
      const response = await fetch(`/api/sheets/history?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}`);
      const data = (await response.json()) as { title?: string; quotes?: QuoteRow[]; error?: string };
      if (!response.ok || data.error) throw new Error(data.error ?? "โหลดประวัติราคาไม่สำเร็จ");
      return data;
    })
      .then((data) => {
        if (cancelled) return;
        setQuotes(data.quotes ?? []);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setMessage(error instanceof Error ? error.message : "โหลดประวัติราคาไม่สำเร็จ");
        setQuotes([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sheets.signedIn, sheets.spreadsheetId]);

  if (!sheets.ready) {
    return (
      <div className="space-y-4">
        <PageHeader title="ประวัติบิล" icon={UiIcons.history} />
        <p className="text-sm text-muted">กำลังโหลด…</p>
      </div>
    );
  }

  if (!sheets.signedIn || !sheets.spreadsheetId) {
    return (
      <div className="space-y-4">
        <PageHeader title="ประวัติบิล" icon={UiIcons.history} />
        <EmptyState
          title="ยังไม่ได้เชื่อมชีต"
          description="ตั้งค่าชีต"
          icon={UiIcons.settings}
          action={<PrimaryCtaLink href="/settings" icon={UiIcons.settings}>ตั้งค่า</PrimaryCtaLink>}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader title="ประวัติบิล" icon={UiIcons.history} />
      {message ? <StatusNoticeBanner kind={inferNoticeKind(message)}>{message}</StatusNoticeBanner> : null}
      {loading ? (
        <p className="text-sm text-muted">กำลังโหลด…</p>
      ) : quotes.length === 0 ? (
        <EmptyState title="ยังไม่มีบิล" description="อัปโหลดแล้วบันทึก" icon={UiIcons.recordBill} />
      ) : (
        <ul className="space-y-3">
          {quotes.map((quote) => (
            <li key={quote.docId} className="glass-card rounded-3xl p-4">
              <p className="font-normal">{quote.supplierName || UNKNOWN_SUPPLIER_LABEL}</p>
              <p className="text-sm text-muted">
                {quote.docType === "quote" ? "ใบเสนอราคา" : "บิล"} · <span className="num">{formatDisplayDate(quote.docDate) || "—"}</span>
              </p>
              <p className="num mt-2 text-sm">
                ยอดบิล {formatBaht(quote.statedTotal)} · คำนวณ {formatBaht(quote.calculatedTotal)}
                {quote.totalsMatch === "true" ? (
                  <span className="text-ok"> · ตรงกัน</span>
                ) : (
                  <span className="text-amber"> · ไม่ตรง</span>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}