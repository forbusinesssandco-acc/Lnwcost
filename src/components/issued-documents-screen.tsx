"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { IssuedDocKind } from "@/constants/sheets";
import { HomeSalesDocHost, prefetchSalesDocEditors } from "@/components/home-sales-doc-host";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { useSmoothPercent } from "@/hooks/use-smooth-percent";
import { DocumentLightbox } from "@/components/import-quote-document-preview";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { GlassHint } from "@/components/glass-hint";
import { GlassSelect } from "@/components/glass-select";
import { PdfCanvasThumbnail } from "@/components/pdf-canvas-document";
import { DeleteTrashGlyph, DownloadToDeviceGlyph, LucideGlyph, UiIcons } from "@/components/icons";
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
import { formatDisplayDate } from "@/lib/dates";
import { saveTrashFromDelete } from "@/lib/offline/sheet-trash";
import type { SheetDeleteSnapshot } from "@/lib/sheets/mutate";
import { formatBaht } from "@/utils/format";
import { safeGoogleHref } from "@/lib/google-external-links";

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

function issuedDocCreatedDisplay(createdAt: string): string {
  const raw = createdAt.trim();
  if (!raw) return "";
  const datePart = raw.includes("T") ? raw.slice(0, 10) : raw;
  return formatDisplayDate(datePart, "/") || datePart;
}

function issuedDocSecondaryMetaLine(row: IssuedDocRow): string {
  const total = row.statedTotal?.trim() ?? "";
  const totalDisplay = total ? `${formatBaht(total)} บาท` : "";
  return [
    issuedDocCreatedDisplay(row.createdAt),
    row.companyName.trim(),
    row.counterpartyName.trim(),
    totalDisplay,
  ]
    .filter(Boolean)
    .join(" · ");
}

const issuedDocRowClass = "flex items-start gap-2 py-3.5 sm:gap-3";
const issuedDocPreviewThumbClass = "h-12 w-9 shrink-0 overflow-hidden rounded-lg border border-line bg-white";
const issuedDocRowBodyClass = "flex min-w-0 flex-1 flex-col gap-1";
const issuedDocRowActionsClass =
  "flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto pt-0.5";
const issuedDocActionIconClass = `glass-btn glass-btn-quiet spring flex size-9 shrink-0 items-center justify-center rounded-xl touch-manipulation disabled:opacity-45 ${focusRing}`;

const issuedDocsCache = new Map<string, { rows: IssuedDocRow[]; message: string }>();
const issuedDocsInflight = new Map<string, Promise<{ documents?: IssuedDocRow[]; error?: string }>>();

function fetchIssuedDocsPayload(spreadsheetId: string, force: boolean) {
  if (!force) {
    const pending = issuedDocsInflight.get(spreadsheetId);
    if (pending) return pending;
  }
  const run = fetch(`/api/sheets/issued-docs?spreadsheetId=${encodeURIComponent(spreadsheetId)}`)
    .then(async (response) => (await response.json()) as { documents?: IssuedDocRow[]; error?: string })
    .finally(() => {
      if (issuedDocsInflight.get(spreadsheetId) === run) issuedDocsInflight.delete(spreadsheetId);
    });
  issuedDocsInflight.set(spreadsheetId, run);
  return run;
}

function rememberIssuedDocs(spreadsheetId: string, rows: IssuedDocRow[], message: string) {
  issuedDocsCache.set(spreadsheetId, { rows, message });
}

const drivePdfBytesInflight = new Map<string, Promise<ArrayBuffer>>();

function fetchDrivePdfBytes(fileId: string): Promise<ArrayBuffer> {
  const cached = drivePdfBytesInflight.get(fileId);
  if (cached) return cached;
  const run = fetch(`/api/drive/download?fileId=${encodeURIComponent(fileId)}`)
    .then(async (response) => {
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "ดาวน์โหลดไม่ได้");
      }
      return response.arrayBuffer();
    })
    .catch((error) => {
      drivePdfBytesInflight.delete(fileId);
      throw error;
    });
  drivePdfBytesInflight.set(fileId, run);
  return run;
}

function issuedDocPdfFileName(number: string): string {
  const base = number.trim();
  return base ? `${base}.pdf` : "document.pdf";
}

function IssuedDocPreviewButton({ row, disabled }: { row: IssuedDocRow; disabled?: boolean }) {
  const [bytes, setBytes] = useState<ArrayBuffer | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const kindLabel = issuedDocKindLabel(row.kind);
  const fileName = issuedDocPdfFileName(row.number);
  const cacheKey = `issued-doc-list:${row.driveFileId}`;
  const previewLabel = `ดูตัวอย่าง${kindLabel} ${row.number}`;

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      setBytes(null);
      setFailed(false);
    });
    void fetchDrivePdfBytes(row.driveFileId)
      .then((pdf) => {
        if (!cancelled) setBytes(pdf);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [row.driveFileId]);

  useEffect(() => {
    if (!bytes) {
      queueMicrotask(() => setObjectUrl(null));
      return;
    }
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    queueMicrotask(() => setObjectUrl(url));
    return () => URL.revokeObjectURL(url);
  }, [bytes]);

  return (
    <>
      <div className={issuedDocPreviewThumbClass}>
        <GlassHint hint={failed ? "โหลดตัวอย่างไม่ได้" : previewLabel} wrapperClassName="size-full">
          <button
            type="button"
            className={`group/thumb spring relative flex size-full flex-col touch-manipulation disabled:opacity-45 ${focusRing}`}
            disabled={disabled || failed || !bytes}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={failed ? "โหลดตัวอย่างไม่ได้" : previewLabel}
            onClick={() => setOpen(true)}
          >
            {failed ? (
              <span className="flex size-full items-center justify-center text-muted">
                <LucideGlyph icon={UiIcons.filePdf} size={20} />
              </span>
            ) : bytes ? (
              <>
                <PdfCanvasThumbnail
                  bytes={bytes}
                  cacheKey={cacheKey}
                  maxCssWidth={72}
                  className="pointer-events-none size-full bg-white object-cover object-top"
                />
                <span
                  className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover/thumb:bg-ink/10 group-focus-visible/thumb:bg-ink/10 group-hover/thumb:opacity-100 group-focus-visible/thumb:opacity-100"
                  aria-hidden
                >
                  <LucideGlyph
                    icon={UiIcons.zoomIn}
                    size={20}
                    className="text-ink/35 opacity-0 transition-opacity duration-200 group-hover/thumb:opacity-100 group-focus-visible/thumb:opacity-100"
                  />
                </span>
              </>
            ) : (
              <span className="flex size-full items-center justify-center text-emerald">
                <LucideGlyph icon={UiIcons.loader} size={18} className="animate-spin" />
              </span>
            )}
          </button>
        </GlassHint>
      </div>
      {open && bytes && objectUrl ? (
        <DocumentLightbox
          url={objectUrl}
          fileName={fileName}
          image={false}
          pdf
          pdfBytes={bytes}
          startPage={1}
          ariaLabel={`ตัวอย่าง${kindLabel} ${row.number}`}
          onClose={() => setOpen(false)}
        />
      ) : open ? (
        <DismissibleOverlay
          open
          onDismiss={() => setOpen(false)}
          zIndexClass="z-[120]"
          contentClassName="mx-auto w-full max-w-[min(28rem,calc(100%-0.5rem))]"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={previewLabel}
            className="glass-card space-y-3 rounded-3xl p-4 sm:p-5"
          >
            <p className="text-sm text-muted">กำลังโหลดตัวอย่าง…</p>
            <Button type="button" variant="cancel" className="min-h-11 w-full" onClick={() => setOpen(false)}>
              ปิด
            </Button>
          </div>
        </DismissibleOverlay>
      ) : null}
    </>
  );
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

  const loadGen = useRef(0);

  const load = useCallback(
    async (force = false) => {
      const spreadsheetId = sheets.spreadsheetId;
      if (!sheets.signedIn || !spreadsheetId) return;
      const cached = issuedDocsCache.get(spreadsheetId);
      if (!force && cached) {
        setRows(cached.rows);
        setMessage(cached.message);
      }
      const gen = ++loadGen.current;
      if (force || !cached) setRefreshing(true);
      try {
        const data = await fetchIssuedDocsPayload(spreadsheetId, force);
        if (gen !== loadGen.current) return;
        if (data.error) {
          if (!cached || force) {
            setMessage(data.error);
            setRows([]);
            rememberIssuedDocs(spreadsheetId, [], data.error);
          }
          return;
        }
        const next = data.documents ?? [];
        setMessage("");
        setRows(next);
        rememberIssuedDocs(spreadsheetId, next, "");
      } catch (error) {
        if (gen !== loadGen.current) return;
        if (!cached || force) {
          setMessage(error instanceof Error ? error.message : "อ่านรายการเอกสารไม่ได้");
        }
      } finally {
        if (gen === loadGen.current) setRefreshing(false);
      }
    },
    [sheets.signedIn, sheets.spreadsheetId],
  );

  const refreshAfterEditor = useCallback(() => {
    closeSalesDocEditors();
    void load(true);
  }, [closeSalesDocEditors, load]);

  useEffect(() => {
    void load();
  }, [load]);

  async function download(row: IssuedDocRow) {
    setDownloadingId(row.driveFileId);
    setMessage("");
    try {
      const pdf = await fetchDrivePdfBytes(row.driveFileId);
      const url = URL.createObjectURL(new Blob([pdf], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = issuedDocPdfFileName(row.number);
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "ดาวน์โหลดไม่ได้");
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
    setCancelProgressStep("ย้ายไปถังขยะ");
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
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        snapshot?: SheetDeleteSnapshot | null;
        trashId?: string | null;
      };
      if (!response.ok) {
        setMessage(data.error ?? "ยกเลิกเอกสารไม่สำเร็จ");
        return;
      }
      if (data.snapshot && !data.trashId) {
        await saveTrashFromDelete({
          accountId: sheets.accountId,
          spreadsheetId: sheets.spreadsheetId,
          snapshot: data.snapshot,
          driveFileIds: [row.driveFileId],
        });
      }
      setCancelProgressStep("ย้ายไฟล์ PDF ไปถังขยะ Drive");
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
              void load(true);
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
        <SectionHead title="รายการเอกสาร" />
        {refreshing && rows.length === 0 ? (
          <p className="text-sm text-muted">กำลังโหลด…</p>
        ) : rows.length === 0 ? (
          <EmptyState
            unframed
            title="ยังไม่มีเอกสารที่ออกเอง"
            description="สร้างใบสั่งซื้อหรือใบเสนอราคาจากหน้าหลัก รายการจะปรากฏที่นี่หลังบันทึก"
            action={<PrimaryCtaLink href="/" icon={UiIcons.home}>ไปหน้าหลัก</PrimaryCtaLink>}
          />
        ) : (
          <ul className={operateRecordListClass} aria-label="เอกสารที่สร้าง">
            {rows.map((row) => {
              const secondaryMeta = issuedDocSecondaryMetaLine(row);
              const convertTargets = issuedDocConvertTargets(row.kind);
              const rowBusy =
                downloadingId !== "" ||
                cancelProgressOpen ||
                convertLoading ||
                convertPrompt !== null ||
                attachmentDeleting;
              return (
              <li key={row.salesDocId || row.driveFileId} className={issuedDocRowClass}>
                <IssuedDocPreviewButton row={row} disabled={rowBusy} />
                <div className={issuedDocRowBodyClass}>
                  <p className="text-sm text-ink">
                    <span className="text-muted">{issuedDocKindLabel(row.kind)} · </span>
                    {row.number}
                  </p>
                  {secondaryMeta ? (
                    <p className="num text-xs tabular-nums text-muted">{secondaryMeta}</p>
                  ) : null}
                  <div className={issuedDocRowActionsClass}>
                  {row.attachments?.map((file) => {
                    const shortName =
                      file.name.length > 48 ? `${file.name.slice(0, 45)}…` : file.name;
                    return (
                      <span
                        key={file.driveFileId}
                        className="inline-flex max-w-full flex-wrap items-center gap-1.5"
                      >
                        <span className="min-w-0 truncate text-xs text-muted">
                          แนบ · {shortName}
                        </span>
                        {safeGoogleHref(file.driveUrl) ? (
                        <a
                          href={safeGoogleHref(file.driveUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`glass-btn glass-btn-quiet spring inline-flex min-h-9 items-center rounded-[1rem] px-3 text-xs touch-manipulation ${focusRing}`}
                        >
                          <span className="glass-btn-label">เปิด</span>
                        </a>
                        ) : null}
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
                          ลบแนบ
                        </Button>
                      </span>
                    );
                  })}
                  {convertTargets.length > 0 ? (
                    <GlassHint hint="แปลงเป็นเอกสารถัดไป">
                      <GlassSelect
                        value=""
                        icon={UiIcons.convertIssuedDoc}
                        aria-label={`แปลง${issuedDocKindLabel(row.kind)} ${row.number}`}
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
                    </GlassHint>
                  ) : null}
                  {safeGoogleHref(row.driveUrl) ? (
                  <GlassHint hint="เปิดใน Drive">
                    <a
                      href={safeGoogleHref(row.driveUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="เปิดใน Drive"
                      className={issuedDocActionIconClass}
                    >
                      <LucideGlyph icon={UiIcons.driveFolder} size={18} />
                    </a>
                  </GlassHint>
                  ) : null}
                  <GlassHintIconButton
                    hint="ดาวน์โหลด PDF"
                    ariaLabel="ดาวน์โหลด PDF"
                    className="glass-btn-emphasis !size-9 rounded-xl"
                    disabled={rowBusy}
                    onClick={() => void download(row)}
                  >
                    {downloadingId === row.driveFileId ? (
                      <LucideGlyph icon={UiIcons.loader} size={18} className="animate-spin" />
                    ) : (
                      <DownloadToDeviceGlyph size={18} />
                    )}
                  </GlassHintIconButton>
                  <GlassHintIconButton
                    hint="ยกเลิกเอกสาร"
                    ariaLabel="ยกเลิกเอกสาร"
                    className="glass-btn-danger !size-9 rounded-xl"
                    disabled={rowBusy}
                    onClick={() => setCancelTarget(row)}
                  >
                    <LucideGlyph icon={UiIcons.close} size={18} className="text-[var(--color-destructive)]" />
                  </GlassHintIconButton>
                  </div>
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
        description="ย้ายไปถังขยะ กู้คืนได้ภายใน 30 วัน"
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