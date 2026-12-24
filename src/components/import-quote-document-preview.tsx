"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { SyncTargetSummary } from "@/components/sync-target-summary";
import { DeleteTrashGlyph, LucideGlyph, UiIcons } from "@/components/icons";
import { PdfCanvasThumbnail, PdfCanvasViewer } from "@/components/pdf-canvas-document";
import { bundledSupplierSlot, quotationStartPages } from "@/lib/pdf/client-render";
import { ImportStackSheetSyncButton } from "@/components/import-stack-sheet-sync-button";
import { focusRing, GlassHintIconButton } from "@/components/ui";
import { GlassHint, GlassHintTruncated } from "@/components/glass-hint";

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 4;
const ZOOM_STEP = 0.25;

function clampZoom(value: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(value * 100) / 100));
}

function isPdf(mimeType: string, fileName: string): boolean {
  return mimeType === "application/pdf" || fileName.toLowerCase().endsWith(".pdf");
}

function isImage(mimeType: string): boolean {
  return mimeType.startsWith("image/");
}

type LightboxSnapshot = {
  url: string;
  pdfBytes: ArrayBuffer | null;
  startPage: number;
};

function imageLightboxFitMax(): { maxW: number; maxH: number } {
  return {
    maxW: Math.min(window.innerWidth * 0.9, 608),
    maxH: Math.min(window.innerHeight * 0.72, 640),
  };
}

export function DocumentLightbox({
  url,
  fileName,
  image,
  pdf,
  pdfBytes,
  startPage,
  onClose,
  picker,
  ariaLabel = "ตัวอย่างเอกสาร",
  open = true,
  onExitComplete,
}: {
  url: string;
  fileName: string;
  image: boolean;
  pdf: boolean;
  pdfBytes: ArrayBuffer | null;
  startPage: number;
  onClose: () => void;
  open?: boolean;
  onExitComplete?: () => void;
  /** เลือกเอกสารอื่นในกลุ่ม (แถวใต้หัวข้อ) */
  picker?: ReactNode;
  ariaLabel?: string;
}) {
  const dialogTitleId = useId();
  const zoomLabelId = useId();
  const [scale, setScale] = useState(1);
  const [imageFit, setImageFit] = useState<{ w: number; h: number } | null>(null);

  const close = useCallback(() => {
    setScale(1);
    setImageFit(null);
    onClose();
  }, [onClose]);

  const zoomIn = useCallback(() => setScale((value) => clampZoom(value + ZOOM_STEP)), []);
  const zoomOut = useCallback(() => setScale((value) => clampZoom(value - ZOOM_STEP)), []);
  const resetView = useCallback(() => {
    setScale(1);
  }, []);

  useEffect(() => {
    queueMicrotask(() => { setImageFit(null); });
  }, [url]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "+" || event.key === "=") zoomIn();
      if (event.key === "-") zoomOut();
      if (event.key === "0") resetView();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, resetView, zoomIn, zoomOut]);

  const percent = Math.round(scale * 100);
  const pdfReady = pdf && pdfBytes;
  const imageW = imageFit ? Math.round(imageFit.w * scale) : undefined;
  const imageH = imageFit ? Math.round(imageFit.h * scale) : undefined;

  return (
    <DismissibleOverlay
      open={open}
      onDismiss={close}
      onExitComplete={onExitComplete}
      zIndexClass="z-[120]"
      contentClassName="max-w-[min(94vw,40rem)] w-full"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        aria-labelledby={dialogTitleId}
        aria-describedby={zoomLabelId}
        className={`flex w-full min-w-0 flex-col overflow-hidden rounded-2xl border-0 bg-canvas shadow-lg ${
          pdfReady ? "h-[min(84dvh,46rem)]" : "h-[min(78dvh,42rem)] max-w-[min(94vw,40rem)]"
        }`}
      >
        <header className="relative z-20 flex shrink-0 flex-col gap-2 overflow-visible bg-canvas px-3 py-2.5 text-ink sm:px-4">
          <div className="flex w-full items-center gap-2">
          <GlassHintTruncated
            text={fileName}
            className="doc-lightbox-header-title block min-w-0 truncate text-pretty text-sm"
            wrapperClassName="min-w-0 flex-1"
          >
            <span id={dialogTitleId}>{fileName}</span>
          </GlassHintTruncated>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <p id={zoomLabelId} className="sr-only">
              ระดับซูม {percent} เปอร์เซ็นต์
            </p>
            <span className="num min-w-[3.25rem] text-center text-xs text-muted" aria-hidden>
              {percent}%
            </span>
            <GlassHintIconButton hint="ย่อภาพ" ariaLabel="ซูมออก" disabled={scale <= ZOOM_MIN} onClick={zoomOut}>
              <LucideGlyph icon={UiIcons.zoomOut} size={20} />
            </GlassHintIconButton>
            <GlassHintIconButton hint="ขยายภาพ" ariaLabel="ซูมเข้า" disabled={scale >= ZOOM_MAX} onClick={zoomIn}>
              <LucideGlyph icon={UiIcons.zoomIn} size={20} />
            </GlassHintIconButton>
            <GlassHintIconButton hint="รีเซ็ตซูม" ariaLabel="รีเซ็ตการซูม" onClick={resetView}>
              <LucideGlyph icon={UiIcons.rotateCcw} size={18} />
            </GlassHintIconButton>
            <GlassHintIconButton hint="ปิดหน้าต่าง" ariaLabel="ปิด" onClick={close}>
              <LucideGlyph icon={UiIcons.close} size={20} />
            </GlassHintIconButton>
          </div>
          </div>
          {picker ? <div className="w-full min-w-0">{picker}</div> : null}
        </header>

        <div className="relative min-h-0 flex-1">
          {pdfReady ? (
            <PdfCanvasViewer
              bytes={pdfBytes}
              zoom={scale}
              startPage={startPage}
              maxCssWidth={560}
            />
          ) : image ? (
            <div className="size-full overflow-auto bg-canvas p-3 sm:p-5">
              <div className="mx-auto flex w-fit flex-col gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- blob preview */}
                <img
                  src={url}
                  alt={fileName}
                  draggable={false}
                  width={imageW}
                  height={imageH}
                  onLoad={(event) => {
                    const img = event.currentTarget;
                    const { maxW, maxH } = imageLightboxFitMax();
                    const w = img.naturalWidth;
                    const h = img.naturalHeight;
                    if (w < 1 || h < 1) return;
                    const ratio = Math.min(maxW / w, maxH / h, 1);
                    setImageFit({ w: w * ratio, h: h * ratio });
                  }}
                  className="block max-h-none max-w-none shrink-0 select-none rounded-sm border border-line/80 bg-white shadow-[0_2px_12px_rgba(58,82,120,0.12)]"
                  style={
                    imageFit
                      ? { width: imageW, height: imageH }
                      : { maxWidth: "min(90vw, 38rem)", maxHeight: "min(72dvh, 40rem)" }
                  }
                />
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </DismissibleOverlay>
  );
}

export function ImportQuoteDocumentPreview({
  blob,
  mimeType,
  fileName,
  className = "h-40 w-32",
  cacheKey,
  persistIssuedFormatPreview = false,
  previewCacheEpoch = 0,
  onRemove,
  onUnsync,
  onSync,
  sheetLabel = "ยังไม่เลือกชีต",
  folderLabel = "โฟลเดอร์ใน Drive",
  sheetSynced = false,
  syncing = false,
  syncPercent = null,
  syncDisabled = false,
  unsyncing = false,
  unsyncPercent = null,
  createDocument,
  placeholderLabel,
}: {
  blob?: Blob;
  mimeType: string;
  fileName: string;
  /** ไม่มีไฟล์ตัวอย่าง — แสดงข้อความแทนไอคอน (เช่น ชื่อแถวเทียบเร็ว) */
  placeholderLabel?: string;
  className?: string;
  /** Stable id for PDF thumbnail cache (e.g. queue item id). */
  cacheKey?: string;
  /** เก็บ thumbnail ใน IndexedDB (รูปแบบเอกสารในตั้งค่า) */
  persistIssuedFormatPreview?: boolean;
  previewCacheEpoch?: number;
  /** ลบเอกสารนี้จากกลุ่ม (ปุ่มถังขยะมุมขวาบน) */
  onRemove?: () => void;
  /** บันทึกเฉพาะใบนี้ลงชีตฐานข้อมูลรวม */
  onSync?: () => void;
  sheetLabel?: string;
  folderLabel?: string;
  /** นำเอกสารนี้ออกจาก Google Sheet */
  onUnsync?: () => void;
  /** บันทึกลง Google Sheet แล้ว */
  sheetSynced?: boolean;
  syncing?: boolean;
  syncPercent?: number | null;
  /** ปิดปุ่มเมฆชั่วคราว (เช่น กำลังบันทึกทั้งกลุ่ม) */
  syncDisabled?: boolean;
  unsyncing?: boolean;
  unsyncPercent?: number | null;
  /** สร้างเอกสารจากใบนี้ — ไอคอนมุมบน thumbnail (ก่อนเมฆบันทึกชีต) */
  createDocument?: {
    disabled?: boolean;
    onClick: () => void;
  };
}) {
  const [expanded, setExpanded] = useState(false);
  const [lightbox, setLightbox] = useState<LightboxSnapshot | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [confirmUnsync, setConfirmUnsync] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [startPage, setStartPage] = useState(1);
  const [pageReady, setPageReady] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const loadedBlobRef = useRef<string | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const supplierSlot = bundledSupplierSlot(cacheKey);

  useEffect(() => {
    queueMicrotask(() => { setPortalReady(true); });
  }, []);

  const closeLightbox = useCallback(() => {
    setExpanded(false);
  }, []);

  useEffect(() => {
    if (!blob) {
      loadedBlobRef.current = null;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      queueMicrotask(() => {
        setUrl(null);
        setPdfBytes(null);
      });
      return;
    }
    const pdfFile = isPdf(mimeType, fileName);
    const source =
      pdfFile && blob.type !== "application/pdf" ? new Blob([blob], { type: "application/pdf" }) : blob;
    const sourceKey = cacheKey ?? `${fileName}\0${blob.size}\0${blob.type}`;
    const sameSource =
      loadedBlobRef.current === sourceKey && objectUrlRef.current !== null;
    let bytesCancelled = false;

    if (!sameSource) {
      loadedBlobRef.current = sourceKey;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      const next = URL.createObjectURL(source);
      objectUrlRef.current = next;
      queueMicrotask(() => setUrl(next));
    } else {
      queueMicrotask(() => setUrl(objectUrlRef.current));
    }

    if (pdfFile) {
      void source.arrayBuffer().then((bytes) => {
        if (!bytesCancelled) setPdfBytes(bytes);
      });
    } else {
      queueMicrotask(() => setPdfBytes(null));
    }
    return () => {
      bytesCancelled = true;
    };
  }, [blob, cacheKey, fileName, mimeType]);

  useEffect(() => {
    if (!pdfBytes || supplierSlot == null) {
      queueMicrotask(() => {
        setStartPage(1);
        setPageReady(Boolean(pdfBytes) || supplierSlot == null);
      });
      return;
    }
    queueMicrotask(() => setPageReady(false));
    let cancelled = false;
    void quotationStartPages(pdfBytes)
      .then((pages) => {
        if (cancelled) return;
        setStartPage(pages[supplierSlot] ?? 1);
        setPageReady(true);
      })
      .catch(() => {
        if (cancelled) return;
        setStartPage(1);
        setPageReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [pdfBytes, supplierSlot]);

  const pdf = isPdf(mimeType, fileName);
  const image = isImage(mimeType);

  const openLightbox = useCallback(() => {
    if (!url) return;
    if (pdf && !pdfBytes) return;
    setLightbox({
      url,
      pdfBytes: pdf && pdfBytes ? pdfBytes.slice(0) : null,
      startPage,
    });
    setExpanded(true);
  }, [pdf, pdfBytes, startPage, url]);

  const thumbChrome = sheetSynced || onSync || createDocument || onRemove ? (
    <div className="relative z-10 mb-1 flex h-8 items-center justify-end gap-0.5 overflow-visible">
      {createDocument ? (
        <GlassHint hint="สร้างเอกสาร">
          <button
            type="button"
            className={`glass-btn flex size-8 items-center justify-center rounded-lg touch-manipulation disabled:opacity-40 ${focusRing}`}
            aria-label="สร้างเอกสาร"
            disabled={createDocument.disabled}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              if (!createDocument.disabled) createDocument.onClick();
            }}
          >
            <LucideGlyph icon={UiIcons.issueDoc} size={14} className="text-[var(--emerald-ink)]" />
          </button>
        </GlassHint>
      ) : null}
      {onSync || sheetSynced ? (
        <ImportStackSheetSyncButton
          variant="thumb"
          syncing={syncing}
          sheetSaved={sheetSynced}
          syncPercent={syncPercent}
          disabled={syncDisabled}
          onClick={() => onSync?.()}
        />
      ) : null}
      {sheetSynced && onUnsync ? (
        <GlassHint hint="ยกเลิกการบันทึกใบนี้" showHint={!unsyncing} wrapperClassName="size-8 overflow-visible">
          <button
            type="button"
            className={`glass-btn relative flex size-8 shrink-0 items-center justify-center overflow-visible rounded-lg touch-manipulation disabled:opacity-40 ${focusRing}`}
            aria-label={
              unsyncing && unsyncPercent != null
                ? `กำลังยกเลิก ${unsyncPercent} เปอร์เซ็นต์`
                : `ยกเลิกการบันทึก ${fileName}`
            }
            aria-busy={unsyncing}
            disabled={unsyncing}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              if (unsyncing) return;
              setConfirmUnsync(true);
            }}
          >
            <LucideGlyph
              icon={UiIcons.cloudOff}
              size={14}
              className={`text-[var(--color-destructive)]${unsyncing && unsyncPercent != null ? " invisible" : ""}`}
            />
            {unsyncing && unsyncPercent != null ? (
              <span className="num op-progress-pct--destructive pointer-events-none absolute left-1/2 top-1/2 z-[1] -translate-x-1/2 -translate-y-1/2 text-[10px] leading-none tracking-tight tabular-nums">
                {Math.round(unsyncPercent)}%
              </span>
            ) : null}
          </button>
        </GlassHint>
      ) : null}
      {onRemove ? (
        <GlassHint hint="ลบไฟล์นี้">
          <button
            type="button"
            className={`glass-btn flex size-8 items-center justify-center rounded-lg touch-manipulation ${focusRing}`}
            aria-label={`ลบ ${fileName}`}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setConfirmRemove(true);
            }}
          >
            <DeleteTrashGlyph size={14} />
          </button>
        </GlassHint>
      ) : null}
    </div>
  ) : null;

  return (
    <>
      <div className="flex w-full flex-col overflow-visible" dir="ltr">
        {thumbChrome}
        <div className={`relative z-0 shrink-0 ${className}`}>
        <GlassHint
          hint={
            url
              ? `ขยาย ${fileName}`
              : placeholderLabel?.trim() || `ไม่มีตัวอย่างสำหรับ ${fileName || "เอกสาร"}`
          }
          wrapperClassName="absolute inset-0"
        >
        <button
          type="button"
          className={`group/thumb spring absolute inset-0 flex flex-col overflow-hidden rounded-xl border border-line bg-white touch-manipulation ${focusRing}`}
          onClick={() => openLightbox()}
          disabled={!url}
          aria-haspopup="dialog"
          aria-expanded={expanded}
          aria-label={
            url
              ? `ขยาย ${fileName}`
              : placeholderLabel?.trim()
                ? placeholderLabel.trim()
                : `ไม่มีตัวอย่างสำหรับ ${fileName || "เอกสาร"}`
          }
        >
        {image && url ? (
          // eslint-disable-next-line @next/next/no-img-element -- blob preview from IndexedDB
          <img src={url} alt="" className="size-full object-cover object-top" />
        ) : null}
        {pdf &&
        cacheKey &&
        (persistIssuedFormatPreview || (pdfBytes && pageReady)) ? (
          <PdfCanvasThumbnail
            bytes={pdfBytes && pageReady ? pdfBytes : undefined}
            cacheKey={`${cacheKey}:p${startPage}`}
            maxCssWidth={200}
            pageNumber={startPage}
            persistIssuedFormatPreview={persistIssuedFormatPreview}
            previewCacheEpoch={previewCacheEpoch}
            className="size-full"
          />
        ) : null}
        {!url && !(persistIssuedFormatPreview && cacheKey) ? (
          placeholderLabel?.trim() ? (
            <span className="home-compare-thumb-label flex size-full items-center justify-center px-3 py-3 text-center text-ink">
              <span
                className={`text-pretty leading-snug line-clamp-6 font-normal ${
                  placeholderLabel.trim().length <= 2
                    ? "text-[clamp(1.75rem,8vw,2.25rem)] tracking-tight"
                    : placeholderLabel.trim().length <= 6
                      ? "text-[clamp(1.35rem,6vw,1.75rem)]"
                      : "text-base sm:text-lg"
                }`}
              >
                {placeholderLabel.trim()}
              </span>
            </span>
          ) : (
            <span className="flex size-full flex-col items-center justify-center gap-2 px-2 text-center text-xs text-muted">
              <LucideGlyph icon={UiIcons.filePdf} size={28} />
              <span className="line-clamp-2">{fileName}</span>
              {sheetSynced ? (
                <span className="text-[10px] leading-snug text-muted">กด + เลือกไฟล์เดิมเพื่อดูตัวอย่าง</span>
              ) : null}
            </span>
          )
        ) : null}
        {url ? (
          <span
            className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover/thumb:bg-ink/10 group-focus-visible/thumb:bg-ink/10 group-hover/thumb:opacity-100 group-focus-visible/thumb:opacity-100"
            aria-hidden
          >
            <LucideGlyph
              icon={UiIcons.zoomIn}
              size={28}
              className="text-ink/35 opacity-0 transition-opacity duration-200 group-hover/thumb:opacity-100 group-focus-visible/thumb:opacity-100"
            />
          </span>
        ) : null}
        </button>
        </GlassHint>
        </div>
      </div>

      <ConfirmDialog
        open={confirmUnsync}
        onDismiss={() => setConfirmUnsync(false)}
        title="ยกเลิกการบันทึกใบนี้?"
        description={
          <SyncTargetSummary sheetName={sheetLabel} folderName={folderLabel}>
            <p className="text-sm text-muted">
              ใบเสนอราคา การซื้อ ใบ PO ในชีต และโฟลเดอร์ Drive ที่เกี่ยวข้องหายไป ไฟล์ในกลุ่มนำเข้ายังอยู่
            </p>
          </SyncTargetSummary>
        }
        descriptionClassName="w-full max-w-none"
        wide
        intent="unsync"
        confirmLabel="ยกเลิกบันทึก"
        onConfirm={() => {
          setConfirmUnsync(false);
          onUnsync?.();
        }}
      />
      <ConfirmDialog
        open={confirmRemove}
        onDismiss={() => setConfirmRemove(false)}
        title="ลบไฟล์นี้?"
        description={fileName}
        confirmLabel="ลบ"
        onConfirm={() => {
          setConfirmRemove(false);
          onRemove?.();
        }}
      />
      {portalReady && lightbox ? (
        <DocumentLightbox
          open={expanded}
          url={lightbox.url}
          fileName={fileName}
          image={image}
          pdf={pdf}
          pdfBytes={lightbox.pdfBytes}
          startPage={lightbox.startPage}
          onClose={closeLightbox}
          onExitComplete={() => setLightbox(null)}
        />
      ) : null}
    </>
  );
}