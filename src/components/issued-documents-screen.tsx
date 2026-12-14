"use client";

import { useCallback, useEffect, useState } from "react";
import type { IssuedDocKind } from "@/constants/sheets";
import { HomeSalesDocHost, prefetchSalesDocEditors } from "@/components/home-sales-doc-host";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { useSmoothPercent } from "@/hooks/use-smooth-percent";
import { GlassSelect } from "@/components/glass-select";
import { DeleteTrashGlyph, LucideGlyph, UiIcons } from "@/components/icons";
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
import { issuedDocConvertTargets } from "@/lib/po/issued-doc-chain";
import { issuedDocKindLabel } from "@/lib/po/issued-doc-labels";
import {
  launchFromIssuedDoc,
  type IssuedDocDetailPayload,
} from "@/lib/po/launch-from-issued-doc";
import type { SalesDocEditorMode } from "@/lib/po/sales-doc-mode";
import type { PoLaunch } from "@/lib/po/types";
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
  customerReferenceNo?: string;
  remarks?: string;
  attachments?: { driveFileId: string; name: string; driveUrl: string }[];
};

type AttachmentDeleteTarget = {
  poNumber: string;
  name: string;
  driveFileId: string;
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
  const ref = row.customerReferenceNo?.trim() ?? "";
  if (ref) parts.push(`อ้างอิง ${ref}`);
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

type ConvertPrompt = {
  row: IssuedDocRow;
  targetKind: IssuedDocKind;
  mode: SalesDocEditorMode;
};

export function IssuedDocumentsScreen() {
  const sheets = useGoogleSheets();
  const [rows, setRows] = useState<IssuedDocRow[]>([]);
  const [message, setMessage] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingId, setDownloadingId] = useState("");
  const [cancelTarget, setCancelTarget] = useState<IssuedDocRow | null>(null);
  const [attachmentDeleteTarget, setAttachmentDeleteTarget] =
    useState<AttachmentDeleteTarget | null>(null);
  const [attachmentDeleting, setAttachmentDeleting] = useState(false);
  const [cancelProgressOpen, setCancelProgressOpen] = useState(false);
  const [cancelProgressStep, setCancelProgressStep] = useState("");
  const cancelSmooth = useSmoothPercent();
  const [convertPrompt, setConvertPrompt] = useState<ConvertPrompt | null>(null);
  const [convertLoading, setConvertLoading] = useState(false);
  const [poLaunch, setPoLaunch] = useState<PoLaunch | null>(null);
  const [quoteLaunch, setQuoteLaunch] = useState<PoLaunch | null>(null);
  const [taxInvoiceLaunch, setTaxInvoiceLaunch] = useState<PoLaunch | null>(null);
  const [deliveryNoteLaunch, setDeliveryNoteLaunch] = useState<PoLaunch | null>(null);
  const [invoiceLaunch, setInvoiceLaunch] = useState<PoLaunch | null>(null);
  const [billingLaunch, setBillingLaunch] = useState<PoLaunch | null>(null);
  const [receiptLaunch, setReceiptLaunch] = useState<PoLaunch | null>(null);

  const closeSalesDocEditors = useCallback(() => {
    setPoLaunch(null);
    setQuoteLaunch(null);
    setTaxInvoiceLaunch(null);
    setDeliveryNoteLaunch(null);
    setInvoiceLaunch(null);
    setBillingLaunch(null);
    setReceiptLaunch(null);
  }, []);

  const openSalesDocEditor = useCallback((mode: SalesDocEditorMode, launch: PoLaunch) => {
    prefetchSalesDocEditors();
    closeSalesDocEditors();
    if (mode === "quote") setQuoteLaunch(launch);
    else if (mode === "tax-invoice") setTaxInvoiceLaunch(launch);
    else if (mode === "delivery-note") setDeliveryNoteLaunch(launch);
    else if (mode === "invoice") setInvoiceLaunch(launch);
    else if (mode === "billing") setBillingLaunch(launch);
    else if (mode === "receipt") setReceiptLaunch(launch);
    else setPoLaunch(launch);
  }, [closeSalesDocEditors]);

  useEffect(() => {
    prefetchSalesDocEditors();
  }, []);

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

  const refreshAfterEditor = useCallback(() => {
    closeSalesDocEditors();
    void load(true);
  }, [closeSalesDocEditors, load]);

  useEffect(() => {
    queueMicrotask(() => { void load(); });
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

  async function confirmConvert() {
    const prompt = convertPrompt;
    if (!prompt || !sheets.spreadsheetId || convertLoading) return;
    setConvertLoading(true);
    setMessage("");
    try {
      const params = new URLSearchParams({
        spreadsheetId: sheets.spreadsheetId,
        kind: prompt.row.kind,
        salesDocId: prompt.row.salesDocId,
      });
      const response = await fetch(`/api/sheets/issued-doc?${params.toString()}`);
      const data = (await response.json().catch(() => ({}))) as {
        document?: IssuedDocDetailPayload;
        error?: string;
      };
      if (!response.ok || !data.document) {
        setMessage(data.error ?? "อ่านเอกสารจากชีตไม่ได้");
        return;
      }
      if ((data.document.lines?.length ?? 0) === 0) {
        setMessage("ไม่มีรายการในชีต — แปลงไม่ได้");
        return;
      }
      openSalesDocEditor(
        prompt.mode,
        launchFromIssuedDoc(data.document, { convertTo: prompt.targetKind }),
      );
      setConvertPrompt(null);
    } finally {
      setConvertLoading(false);
    }
  }

  async function confirmDeleteAttachment() {
    const target = attachmentDeleteTarget;
    if (!target || attachmentDeleting) return;
    setAttachmentDeleting(true);
    setMessage("");
    try {
      const response = await fetch("/api/drive/file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileIds: [target.driveFileId] }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setMessage(data.error ?? "ลบไฟล์แนบไม่สำเร็จ");
        return;
      }
      setAttachmentDeleteTarget(null);
      setRows((current) => {
        const next = current.map((row) => {
          if (row.kind !== "po" || row.number !== target.poNumber || !row.attachments?.length) {
            return row;
          }
          const attachments = row.attachments.filter(
            (file) => file.driveFileId !== target.driveFileId,
          );
          return attachments.length > 0 ? { ...row, attachments } : { ...row, attachments: undefined };
        });
        if (sheets.spreadsheetId) rememberIssuedDocs(sheets.spreadsheetId, next, "");
        return next;
      });
    } finally {
      setAttachmentDeleting(false);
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
          <PageHeader title="เอกสารที่สร้าง" icon={UiIcons.documents} />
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
          <PageHeader title="เอกสารที่สร้าง" icon={UiIcons.documents} />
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
          title="รายการเอกสาร"
          hint="แปลงเป็นขั้นถัดไป ดาวน์โหลด PDF หรือเปิดใน Drive"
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
              const convertTargets = issuedDocConvertTargets(row.kind);
              const rowBusy =
                downloadingId !== "" ||
                cancelProgressOpen ||
                convertLoading ||
                convertPrompt !== null ||
                attachmentDeleting;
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
                  {row.attachments?.map((file) => {
                    const shortName =
                      file.name.length > 72 ? `${file.name.slice(0, 69)}…` : file.name;
                    return (
                      <div
                        key={file.driveFileId}
                        className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border/60 pt-2"
                      >
                        <p className="min-w-0 flex-1 text-xs text-muted">
                          แนบ · ใบเสนอราคาซัพพลายเออร์ · {shortName}
                        </p>
                        <a
                          href={file.driveUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`glass-btn glass-btn-quiet spring inline-flex min-h-9 items-center rounded-[1rem] px-3 text-xs touch-manipulation ${focusRing}`}
                        >
                          <span className="glass-btn-label">เปิดใน Drive</span>
                        </a>
                        <Button
                          type="button"
                          variant="danger"
                          className="min-h-9 shrink-0 rounded-[1rem] px-3 text-xs"
                          disabled={rowBusy}
                          onClick={() =>
                            setAttachmentDeleteTarget({
                              poNumber: row.number,
                              name: file.name,
                              driveFileId: file.driveFileId,
                            })
                          }
                        >
                          <DeleteTrashGlyph size={14} />
                          ลบไฟล์แนบ
                        </Button>
                      </div>
                    );
                  })}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {convertTargets.length > 0 ? (
                    <GlassSelect
                      value=""
                      placeholder="แปลงเป็น…"
                      aria-label={`แปลง${issuedDocKindLabel(row.kind)} ${row.number}`}
                      className="min-h-11 w-[11.5rem] shrink-0"
                      menuMinWidth={220}
                      disabled={rowBusy || !row.salesDocId}
                      options={convertTargets.map((target) => ({
                        value: target.targetKind,
                        label: issuedDocKindLabel(target.targetKind),
                      }))}
                      onChange={(kind) => {
                        const target = convertTargets.find((item) => item.targetKind === kind);
                        if (!target) return;
                        setConvertPrompt({
                          row,
                          targetKind: target.targetKind,
                          mode: target.mode,
                        });
                      }}
                    />
                  ) : null}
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
                    disabled={rowBusy}
                    onClick={() => void download(row)}
                  >
                    {downloadingId === row.driveFileId ? "กำลังดาวน์โหลด…" : "ดาวน์โหลด PDF"}
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    className="min-h-11 shrink-0 rounded-[1.25rem] px-4 text-sm"
                    disabled={rowBusy}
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
        open={convertPrompt !== null}
        onDismiss={() => {
          if (!convertLoading) setConvertPrompt(null);
        }}
        title={
          convertPrompt
            ? `แปลงเป็น${issuedDocKindLabel(convertPrompt.targetKind)}?`
            : ""
        }
        description={
          convertPrompt
            ? `${issuedDocKindLabel(convertPrompt.row.kind)} ${convertPrompt.row.number} · เปิดตัวแก้ไขพร้อมรายการจากชีต ตรวจเลขที่ก่อนบันทึก`
            : undefined
        }
        confirmLabel="ดำเนินการ"
        tone="neutral"
        intent="save"
        pending={convertLoading}
        onConfirm={() => void confirmConvert()}
      />
      <ConfirmDialog
        open={attachmentDeleteTarget !== null}
        onDismiss={() => {
          if (!attachmentDeleting) setAttachmentDeleteTarget(null);
        }}
        title="ลบไฟล์แนบใบเสนอราคา?"
        description={
          attachmentDeleteTarget
            ? `${attachmentDeleteTarget.poNumber} · ${attachmentDeleteTarget.name} · ลบเฉพาะไฟล์ใน Drive ไม่ยกเลิกใบสั่งซื้อ`
            : undefined
        }
        confirmLabel="ลบ"
        onConfirm={() => void confirmDeleteAttachment()}
        pending={attachmentDeleting}
      />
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
      <HomeSalesDocHost
        poLaunch={poLaunch}
        quoteLaunch={quoteLaunch}
        taxInvoiceLaunch={taxInvoiceLaunch}
        deliveryNoteLaunch={deliveryNoteLaunch}
        invoiceLaunch={invoiceLaunch}
        billingLaunch={billingLaunch}
        receiptLaunch={receiptLaunch}
        onPoClose={refreshAfterEditor}
        onQuoteClose={refreshAfterEditor}
        onTaxInvoiceClose={refreshAfterEditor}
        onDeliveryNoteClose={refreshAfterEditor}
        onInvoiceClose={refreshAfterEditor}
        onBillingClose={refreshAfterEditor}
        onReceiptClose={refreshAfterEditor}
      />
    </div>
  );
}