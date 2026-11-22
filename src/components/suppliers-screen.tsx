"use client";

import { useEffect, useState } from "react";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { Card, EmptyState, PageHeader, PrimaryCtaLink } from "@/components/ui";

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
      <div className="page-enter space-y-4">
        <PageHeader title="ซัพพลายเออร์" lead="รายชื่อจากแท็บ suppliers ในชีตหลัก" />
        <EmptyState
          title="ยังไม่ได้เชื่อมชีต"
          description="ซิงก์บิลครั้งแรกเพื่อบันทึกซัพพลายเออร์ลงชีต"
          action={<PrimaryCtaLink href="/settings">ไปตั้งค่า</PrimaryCtaLink>}
        />
      </div>
    );
  }

  return (
    <div className="page-enter space-y-4">
      <PageHeader title="ซัพพลายเออร์" lead="หนึ่งธุรกิจใช้หนึ่งชีต — แชร์ทีมผ่าน Google" />
      {message ? (
        <Card className="status-chip-warn border">
          <p className="text-sm">{message}</p>
        </Card>
      ) : null}
      {rows.length === 0 ? (
        <EmptyState title="ยังไม่มีซัพพลายเออร์ในชีต" description="บันทึกบิลพร้อมชื่อร้านแล้วซิงก์" />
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