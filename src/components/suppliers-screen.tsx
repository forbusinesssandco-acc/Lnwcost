"use client";

import { useEffect, useState } from "react";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { UiIcons } from "@/components/icons";
import { StatusNoticeBanner } from "@/components/status-notice-banner";
import { EmptyState, PageHeader, PrimaryCtaLink } from "@/components/ui";
import { inferNoticeKind } from "@/lib/notice-kind";

interface SupplierRow {
  supplierId: string;
  supplierName: string;
  taxId: string;
  note: string;
  createdAt: string;
}

export function SuppliersScreen() {
  const sheets = useGoogleSheets();
  const [rows, setRows] = useState<SupplierRow[]>([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!sheets.signedIn || !sheets.spreadsheetId) return;
    let cancelled = false;
    void fetch(`/api/sheets/history?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}`)
      .then((response) => response.json())
      .then((data: { suppliers?: SupplierRow[]; error?: string }) => {
        if (cancelled) return;
        if (data.error) {
          setMessage(data.error);
          return;
        }
        setRows(
          [...(data.suppliers ?? [])].sort((a, b) =>
            (a.supplierName || a.supplierId).localeCompare(b.supplierName || b.supplierId, "th"),
          ),
        );
      });
    return () => {
      cancelled = true;
    };
  }, [sheets.signedIn, sheets.spreadsheetId]);

  if (!sheets.signedIn || !sheets.spreadsheetId) {
    return (
      <div className="space-y-4">
        <PageHeader title="ซัพพลายเออร์" hint="จากชีต" icon={UiIcons.suppliers} />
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
      <PageHeader title="ซัพพลายเออร์" hint="แท็บ suppliers ในชีต" icon={UiIcons.suppliers} />
      {message ? <StatusNoticeBanner kind={inferNoticeKind(message)}>{message}</StatusNoticeBanner> : null}
      {rows.length === 0 ? (
        <EmptyState title="ยังไม่มีรายชื่อ" description="อัปโหลดแล้วบันทึก" icon={UiIcons.recordBill} />
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.supplierId} className="glass-card rounded-3xl p-4">
              <p className="font-normal">{row.supplierName || row.supplierId}</p>
              {row.taxId ? <p className="text-sm text-muted">เลขผู้เสียภาษี {row.taxId}</p> : null}
              {row.note ? <p className="mt-1 text-sm text-muted">{row.note}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}