"use client";

import { useEffect, useState } from "react";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { Card, EmptyState, PageHeader, PrimaryCtaLink } from "@/components/ui";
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
  const [message, setMessage] = useState("");
  const [title, setTitle] = useState("");

  useEffect(() => {
    if (!sheets.signedIn || !sheets.spreadsheetId) return;
    let cancelled = false;
    void fetch(`/api/sheets/history?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}`)
      .then((response) => response.json())
      .then((data: { title?: string; quotes?: QuoteRow[]; error?: string }) => {
        if (cancelled) return;
        if (data.error) {
          setMessage(data.error);
          return;
        }
        setTitle(data.title ?? "");
        setQuotes(data.quotes ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, [sheets.signedIn, sheets.spreadsheetId]);

  if (!sheets.signedIn || !sheets.spreadsheetId) {
    return (
      <div className="page-enter space-y-4">
        <PageHeader title="ประวัติบิล" lead="อ่านจากชีตหลัก — Google Sheets เป็นข้อมูลหลัก" />
        <EmptyState
          title="ยังไม่ได้เชื่อมชีต"
          description="เชื่อมชีตในการตั้งค่าแล้วซิงก์บิล จึงจะเห็นประวัติที่นี่"
          action={<PrimaryCtaLink href="/settings">ไปตั้งค่า</PrimaryCtaLink>}
        />
      </div>
    );
  }

  return (
    <div className="page-enter space-y-4">
      <PageHeader
        title="ประวัติบิล"
        lead={title ? `ชีต ${title}` : "รายการใบเสนอราคาและบิลที่ซิงก์แล้ว"}
      />
      {message ? (
        <Card className="status-chip-warn border">
          <p className="text-sm">{message}</p>
        </Card>
      ) : null}
      {quotes.length === 0 ? (
        <EmptyState title="ยังไม่มีบิลในชีต" description="บันทึกและซิงก์จากหน้าตรวจยอด" />
      ) : (
        <ul className="space-y-3">
          {quotes.map((quote) => (
            <li key={quote.docId} className="glass-card rounded-3xl p-4">
              <p className="font-normal">{quote.supplierName || "ไม่ระบุซัพพลายเออร์"}</p>
              <p className="text-sm text-muted">
                {quote.docType === "quote" ? "ใบเสนอราคา" : "บิล"} · <span className="num">{quote.docDate || "—"}</span>
              </p>
              <p className="num mt-2 text-sm">
                ยอดบิล {formatBaht(quote.statedTotal)} · คำนวณ {formatBaht(quote.calculatedTotal)}
                {quote.totalsMatch === "true" ? (
                  <span className="text-emerald"> · ตรงกัน</span>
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