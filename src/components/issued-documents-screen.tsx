"use client";

import { useCallback, useEffect, useState } from "react";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { useSmoothPercent } from "@/hooks/use-smooth-percent";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { StatusNoticeBanner } from "@/components/status-notice-banner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { OperationProgressDialog } from "@/components/operation-progress-dialog";
import {
  Button,
  EmptyState,
  GlassHintIconButton,
  PageHeader,
  PrimaryCtaLink,
  focusRing,
  operateRecordListClass,
  operateRecordRowClass,
} from "@/components/ui";
import { BentoTile, SectionHead } from "@/components/ui-surface";
import { inferNoticeKind } from "@/lib/notice-kind";
import { issuedDocKindLabel } from "@/lib/po/issued-doc-labels";
import { formatBaht } from "@/utils/format";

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
  lineCount?: number;
  statedTotal?: string;
  vatAmount?: string;
  paymentTerms?: string;
  dueDate?: string;
  remarks?: string;
};

function vatAmountPositive(value: string): boolean {
  const n = Number.parseFloat(value.replace(/,/g, ""));
  return Number.isFinite(n) && n > 0;
}

function issuedDocAmountLine(row: IssuedDocRow): string {
  const parts: string[] = [];
  const lineCount = row.lineCount ?? 0;
  if (lineCount > 0) parts.push(`${lineCount} รายการ`);
  const total = row.statedTotal?.trim() ?? "";
  if (total) parts.push(`รวม ${formatBaht(total)} บาท`);
  const vat = row.vatAmount?.trim() ?? "";
  if (vat && vatAmountPositive(vat)) parts.push(`VAT ${formatBaht(vat)}`);
  return parts.join(" · ");
}

function issuedDocScheduleLine(row: IssuedDocRow): string {
  const parts: string[] = [];
  const due = row.dueDate?.trim() ?? "";
  if (due) {
    parts.push(row.kind === "po" ? `กำหนดส่ง ${due}` : `กำหนดชำระ ${due}`);
  }
  const terms = row.paymentTerms?.trim() ?? "";
  if (terms && row.kind !== "po") parts.push(terms);
  return parts.join(" · ");
}

function issuedDocRemarks(row: IssuedDocRow): string {
  const text = row.remarks?.trim() ?? "";
  if (!text) return "";
  return text.length > 96 ? `${text.slice(0, 93)}…` : text;
}

const issuedDocsCache = new Map<string, { rows: IssuedDocRow[]; message: string }>();

function rememberIssuedDocs(spreadsheetId: string, rows: IssuedDocRow[], message: string) {
  issuedDocsCache.set(spreadsheetId, { rows, message });
}

export function IssuedDocumentsScreen() {
  const sheets = useGoogleSheets();
  const [rows, setRows] = useState<IssuedDocRow[]>([]);
  const [message, setMessage] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingId, setDownloadingId] = useState("");
  const [cancelTarget, setCancelTarget] = useState<IssuedDocRow | null>(null);
  const [cancelProgressOpen, setCancelProgressOpen] = useState(false);
  const [cancelProgressStep, setCancelProgressStep] = useState("");
  const cancelSmooth = useSmoothPercent();

  const load = useCallback(
    async (force = false) => {
      const spreadsheetId = sheets.spreadsheetId;
      if (!sheets.signedIn || !spreadsheetId) return;
      if (!force) {
        const cached = issuedDocsCache.get(spreadsheetId);
        if (cached) {
          setRows(cached.rows);
          setMessage(cached.message);
          return;
        }
      }
      const response = await fetch(
        `/api/sheets/issued-docs?spreadsheetId=${encodeURIComponent(spreadsheetId)}`,
      );
      const data = (await response.json()) as { documents?: IssuedDocRow[]; error?: string };
      if (data.error) {
        setMessage(data.error);
        setRows([]);
        rememberIssuedDocs(spreadsheetId, [], data.error);
        return;
      }
      const next = data.documents ?? [];
      setMessage("");
      setRows(next);
      rememberIssuedDocs(spreadsheetId, next, "");
    },
    [sheets.signedIn, sheets.spreadsheetId],
  );

  useEffect(() => {
    void load();
  }, [load]);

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
    if (!row || !sheets.spreadsheetId || cancelProgressOpen) return;
    setCancelTarget(null);
    setCancelProgressOpen(true);
    cancelSmooth.start();
    setCancelProgressStep("ลบแถวในชีต");
    cancelSmooth.aim(12);
    setMessage("");
    let succeeded = false;
    try {
      cancelSmooth.aim(28);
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
      setCancelProgressStep("ลบโฟลเดอร์และไฟล์ใน Drive");
      cancelSmooth.aim(72);
      setRows((current) => {
        const next = current.filter((item) => item.driveFileId !== row.driveFileId);
        if (sheets.spreadsheetId) rememberIssuedDocs(sheets.spreadsheetId, next, "");
        return next;
      });
      setCancelProgressStep("ยกเลิกเอกสารแล้ว");
      cancelSmooth.aim(100);
      succeeded = true;
    } finally {
      window.setTimeout(() => {
        cancelSmooth.clear();
        setCancelProgressOpen(false);
        setCancelProgressStep("");
      }, succeeded ? 350 : 200);
    }
  }

  if (!sheets.signedIn || !sheets.spreadsheetId) {
    return (
      <div className="bento-home pb-6 md:pb-8">
        <BentoTile plain span="bento-span-6">
          <PageHeader
            title="เอกสารที่สร้าง"
            hint="แถวในชีต Sales Doc และ PDF ใน Drive"
            icon={UiIcons.documents}
          />
        </BentoTile>
        <BentoTile span="bento-span-6" className="operate-list-panel">
          <EmptyState
            unframed
            title="ยังไม่ได้เชื่อมชีต"
            description="เข้าสู่ระบบและเลือกชีตหลักในตั้งค่าก่อน"
            action={<PrimaryCtaLink href="/settings" icon={UiIcons.settings}>ไปตั้งค่า</PrimaryCtaLink>}
          />
        </BentoTile>
      </div>
    );
  }

  return (
    <div className="bento-home pb-6 md:pb-8">
      <BentoTile plain span="bento-span-6">
        <div className="flex items-start justify-between gap-3">
          <PageHeader
            title="เอกสารที่สร้าง"
            hint="แถวในชีต Sales Doc และ PDF ใน Drive"
            icon={UiIcons.documents}
          />
          <GlassHintIconButton
            hint="รีเฟรช"
            ariaLabel="รีเฟรชรายการเอกสาร"
            disabled={refreshing || cancelProgressOpen}
            onClick={() => {
              if (refreshing) return;
              setRefreshing(true);
              void load(true).finally(() => setRefreshing(false));
            }}
          >
            <LucideGlyph icon={UiIcons.refresh} size={18} className={refreshing ? "animate-spin" : undefined} />
          </GlassHintIconButton>
        </div>
      </BentoTile>
      {message && inferNoticeKind(message) !== "success" ? (
        <BentoTile span="bento-span-6">
          <StatusNoticeBanner kind={inferNoticeKind(message)}>{message}</StatusNoticeBanner>
        </BentoTile>
      ) : null}
      <BentoTile span="bento-span-6" className="operate-list-panel">
        <SectionHead
          icon={UiIcons.documents}
          title="รายการเอกสาร"
          hint="ดาวน์โหลด PDF หรือเปิดใน Drive"
        />
        {rows.length === 0 ? (
          <EmptyState
            unframed
            title="ยังไม่มีเอกสารที่ออกเอง"
            description="สร้างใบสั่งซื้อหรือใบเสนอราคาจากหน้าหลัก รายการจะปรากฏที่นี่หลังบันทึก"
            action={<PrimaryCtaLink href="/" icon={UiIcons.home}>ไปหน้าหลัก</PrimaryCtaLink>}
          />
        ) : (
          <ul className={operateRecordListClass} aria-label="เอกสารที่สร้าง">
            {rows.map((row) => {
              const amountLine = issuedDocAmountLine(row);
              const scheduleLine = issuedDocScheduleLine(row);
              const remarksLine = issuedDocRemarks(row);
              return (
              <li key={row.salesDocId || row.driveFileId} className={operateRecordRowClass}>
                <span className="inline-flex shrink-0 text-emerald" aria-hidden>
                  <LucideGlyph icon={UiIcons.filePdf} size={22} />
                </span>
                <div className="min-w-0 flex-1 basis-[12rem]">
                  <p className="text-sm text-ink">
                    <span className="text-muted">{issuedDocKindLabel(row.kind)} · </span>
                    {row.number}
                  </p>
                  <p className="text-xs text-muted">
                    {[row.docDate, row.counterpartyName, row.companyName].filter(Boolean).join(" · ")}
                  </p>
                  {amountLine ? (
                    <p className="num mt-0.5 text-xs tabular-nums text-ink">{amountLine}</p>
                  ) : null}
                  {scheduleLine ? <p className="mt-0.5 text-xs text-muted">{scheduleLine}</p> : null}
                  {remarksLine ? <p className="mt-0.5 text-xs text-muted">{remarksLine}</p> : null}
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
                    disabled={downloadingId !== "" || cancelProgressOpen}
                    onClick={() => void download(row)}
                  >
                    {downloadingId === row.driveFileId ? "กำลังดาวน์โหลด…" : "ดาวน์โหลด PDF"}
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    className="min-h-11 shrink-0 rounded-[1.25rem] px-4 text-sm"
                    disabled={downloadingId !== "" || cancelProgressOpen}
                    onClick={() => setCancelTarget(row)}
                  >
                    ยกเลิกเอกสาร
                  </Button>
                </div>
              </li>
            );
            })}
          </ul>
        )}
      </BentoTile>
      <ConfirmDialog
        open={cancelTarget !== null}
        onDismiss={() => setCancelTarget(null)}
        title={
          cancelTarget
            ? `ยกเลิก${issuedDocKindLabel(cancelTarget.kind)} ${cancelTarget.number}?`
            : ""
        }
        description="ลบแถวในชีต โฟลเดอร์และไฟล์ PDF ใน Drive — ทำแล้วย้อนไม่ได้"
        confirmLabel="ยกเลิกเอกสาร"
        onConfirm={() => void confirmCancel()}
      />
      <OperationProgressDialog
        open={cancelProgressOpen}
        title="กำลังยกเลิกเอกสาร"
        percent={cancelSmooth.display ?? 0}
        step={cancelProgressStep}
        reversing
      />
    </div>
  );
}