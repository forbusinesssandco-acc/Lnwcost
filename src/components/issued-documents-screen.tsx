"use client";

import { useCallback, useEffect, useState } from "react";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { StatusNoticeBanner } from "@/components/status-notice-banner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { BentoTile, Button, EmptyState, PageHeader, PrimaryCtaLink, focusRing } from "@/components/ui";
import { inferNoticeKind } from "@/lib/notice-kind";
import { issuedDocKindLabel } from "@/lib/po/issued-doc-labels";

type IssuedDocRow = {
  salesDocId: string;
  kind: string;
  number: string;
  docDate: string;
  companyName: string;
  counterpartyName: string;
  driveUrl: string;
  driveFileId: string;
  createdAt: string;
};

export function IssuedDocumentsScreen() {
  const sheets = useGoogleSheets();
  const [rows, setRows] = useState<IssuedDocRow[]>([]);
  const [message, setMessage] = useState("");
  const [downloadingId, setDownloadingId] = useState("");
  const [cancelTarget, setCancelTarget] = useState<IssuedDocRow | null>(null);
  const [cancelPending, setCancelPending] = useState(false);

  const load = useCallback(() => {
    if (!sheets.signedIn || !sheets.spreadsheetId) return;
    let cancelled = false;
    void fetch(`/api/sheets/issued-docs?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}`)
      .then((response) => response.json())
      .then((data: { documents?: IssuedDocRow[]; error?: string }) => {
        if (cancelled) return;
        if (data.error) {
          setMessage(data.error);
          setRows([]);
          return;
        }
        setMessage("");
        setRows(data.documents ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, [sheets.signedIn, sheets.spreadsheetId]);

  useEffect(() => load(), [load]);

  async function download(row: IssuedDocRow) {
    setDownloadingId(row.driveFileId);
    setMessage("");
    try {
      const response = await fetch(`/api/drive/download?fileId=${encodeURIComponent(row.driveFileId)}`);
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        setMessage(data.error ?? "ดาวน์โหลดไม่ได้");
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = row.number.trim() ? `${row.number.trim()}.pdf` : "document.pdf";
      link.click();
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingId("");
    }
  }

  async function confirmCancel() {
    const row = cancelTarget;
    if (!row || !sheets.spreadsheetId || cancelPending) return;
    setCancelPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/sheets/issued-docs", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spreadsheetId: sheets.spreadsheetId,
          salesDocId: row.salesDocId,
          kind: row.kind,
          docNumber: row.number,
          driveFileId: row.driveFileId,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setMessage(data.error ?? "ยกเลิกเอกสารไม่สำเร็จ");
        return;
      }
      setCancelTarget(null);
      setRows((current) => current.filter((item) => item.driveFileId !== row.driveFileId));
    } finally {
      setCancelPending(false);
    }
  }

  if (!sheets.signedIn || !sheets.spreadsheetId) {
    return (
      <div className="space-y-4">
        <PageHeader title="เอกสารที่สร้าง" hint="อ่านจากชีตและ Drive" icon={UiIcons.filePdf} />
        <EmptyState
          title="ยังไม่พร้อมดูรายการ"
          description="ล็อกอินและเชื่อม Google Sheet ในตั้งค่าก่อน"
          action={<PrimaryCtaLink href="/settings">ไปตั้งค่า</PrimaryCtaLink>}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader title="เอกสารที่สร้าง" hint="บันทึกผ่านระบบเท่านั้น" icon={UiIcons.filePdf} />
      {message && inferNoticeKind(message) !== "success" ? (
        <StatusNoticeBanner kind={inferNoticeKind(message)}>{message}</StatusNoticeBanner>
      ) : null}
      {rows.length === 0 ? (
        <BentoTile span="bento-span-6">
          <EmptyState
            title="ยังไม่มีเอกสาร"
            description="สร้างจากหน้าหลัก แล้วกลับมาดาวน์โหลด PDF ที่นี่"
            action={<PrimaryCtaLink href="/">ไปหน้าหลัก</PrimaryCtaLink>}
          />
        </BentoTile>
      ) : (
        <BentoTile span="bento-span-6" plain>
          <ul className="flex flex-col gap-2">
            {rows.map((row) => (
              <li
                key={row.salesDocId || row.driveFileId}
                className="glass-card flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--line)] p-3"
              >
                <span className="inline-flex shrink-0 text-emerald" aria-hidden>
                  <LucideGlyph icon={UiIcons.filePdf} size={22} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-ink">
                    <span className="text-muted">{issuedDocKindLabel(row.kind)} · </span>
                    {row.number}
                  </p>
                  <p className="text-xs text-muted">
                    {[row.docDate, row.counterpartyName, row.companyName].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <a
                    href={row.driveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`glass-btn glass-btn-quiet spring inline-flex min-h-11 items-center justify-center rounded-[1.25rem] px-4 text-sm touch-manipulation ${focusRing}`}
                  >
                    <span className="glass-btn-label inline-flex items-center justify-center gap-2">เปิดใน Drive</span>
                  </a>
                  <Button
                    type="button"
                    variant="primary"
                    className="min-h-11 shrink-0 rounded-[1.25rem] px-4 text-sm"
                    disabled={downloadingId !== "" || cancelPending}
                    onClick={() => void download(row)}
                  >
                    {downloadingId === row.driveFileId ? "กำลังดาวน์โหลด…" : "ดาวน์โหลด PDF"}
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    className="min-h-11 shrink-0 rounded-[1.25rem] px-4 text-sm"
                    disabled={downloadingId !== "" || cancelPending}
                    onClick={() => setCancelTarget(row)}
                  >
                    ยกเลิกเอกสาร
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </BentoTile>
      )}
      <ConfirmDialog
        open={cancelTarget !== null}
        onDismiss={() => {
          if (!cancelPending) setCancelTarget(null);
        }}
        title={cancelTarget ? `ยกเลิกเอกสาร ${cancelTarget.number}?` : ""}
        description="ลบแถวในชีต โฟลเดอร์และไฟล์ PDF ใน Drive — ทำแล้วย้อนไม่ได้"
        confirmLabel="ลบ"
        pending={cancelPending}
        onConfirm={() => void confirmCancel()}
      />
    </div>
  );
}