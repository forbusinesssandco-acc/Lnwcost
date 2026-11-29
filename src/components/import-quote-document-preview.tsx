"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SyncTargetSummary } from "@/components/sync-target-summary";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { PdfCanvasThumbnail, PdfCanvasViewer } from "@/components/pdf-canvas-document";
import { bundledSupplierSlot, quotationStartPages } from "@/lib/pdf/client-render";
import { ImportStackSheetSyncButton } from "@/components/import-stack-sheet-sync-button";
import { focusRing, GlassHintIconButton } from "@/components/ui";
import { GlassHint } from "@/components/glass-hint";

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

function DocumentLightbox({
  url,
  fileName,
  image,
  pdf,
  pdfBytes,
  startPage,
  onClose,
}: {
  url: string;
  fileName: string;
  image: boolean;
  pdf: boolean;
  pdfBytes: ArrayBuffer | null;
  startPage: number;
  onClose: () => void;
}) {
  const dialogTitleId = useId();
  const zoomLabelId = useId();
  const viewportRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const panStart = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);

  const close = useCallback(() => {
    setScale(1);
    setPan({ x: 0, y: 0 });
    onClose();
  }, [onClose]);

  const zoomIn = useCallback(() => setScale((value) => clampZoom(value + ZOOM_STEP)), []);
  const zoomOut = useCallback(() => setScale((value) => clampZoom(value - ZOOM_STEP)), []);
  const resetView = useCallback(() => {
    setScale(1);
    setPan({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const node = viewportRef.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const delta = event.deltaY > 0 ? -ZOOM_STEP * 0.6 : ZOOM_STEP * 0.6;
      setScale((value) => clampZoom(value + delta));
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, []);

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

  useEffect(() => {
    if (scale <= 1) setPan({ x: 0, y: 0 });
  }, [scale]);

  const onPointerDown = (event: React.PointerEvent) => {
    if (pdf || scale <= 1) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    panStart.current = { px: event.clientX, py: event.clientY, ox: pan.x, oy: pan.y };
  };

  const onPointerMove = (event: React.PointerEvent) => {
    if (!panStart.current) return;
    const dx = event.clientX - panStart.current.px;
    const dy = event.clientY - panStart.current.py;
    setPan({ x: panStart.current.ox + dx, y: panStart.current.oy + dy });
  };

  const onPointerUp = (event: React.PointerEvent) => {
    panStart.current = null;
    try {
      (event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId);
    } catch {
      /* no capture */
    }
  };

  const percent = Math.round(scale * 100);
  const pdfReady = pdf && pdfBytes;

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-2 sm:p-4">
      <button
        type="button"
        aria-label="ปิด"
        className={`absolute inset-0 cursor-default bg-ink/50 backdrop-blur-sm ${focusRing}`}
        onClick={close}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={dialogTitleId}
        aria-describedby={zoomLabelId}
        className={`relative z-10 flex flex-col overflow-hidden border border-line shadow-lg ${
          pdfReady
            ? "glass-card h-[min(96dvh,100%)] w-[min(98vw,64rem)] max-w-full rounded-2xl"
            : "glass-card h-[min(92dvh,56rem)] w-[min(96vw,52rem)] max-w-full rounded-3xl"
        }`}
      >
        <header
          className={`flex shrink-0 flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4 ${
            pdfReady
              ? "absolute inset-x-0 top-0 z-10 border-b border-line bg-canvas/95 text-ink backdrop-blur-md"
              : "border-b border-line"
          }`}
        >
          <p id={dialogTitleId} className="min-w-0 flex-1 truncate text-sm">
            {fileName}
          </p>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <p id={zoomLabelId} className="sr-only">
              ระดับซูม {percent} เปอร์เซ็นต์
            </p>
            <span className="num hidden min-w-[3.25rem] text-center text-xs text-muted sm:inline" aria-hidden>
              {percent}%
            </span>
            <GlassHintIconButton hint="ย่อภาพ" ariaLabel="ซูมออก" disabled={scale <= ZOOM_MIN} onClick={zoomOut}>
              <LucideGlyph icon={UiIcons.minus} size={20} />
            </GlassHintIconButton>
            <GlassHintIconButton hint="ขยายภาพ" ariaLabel="ซูมเข้า" disabled={scale >= ZOOM_MAX} onClick={zoomIn}>
              <LucideGlyph icon={UiIcons.plus} size={20} />
            </GlassHintIconButton>
            <GlassHintIconButton hint="รีเซ็ตซูม" ariaLabel="รีเซ็ตการซูม" onClick={resetView}>
              <LucideGlyph icon={UiIcons.rotateCcw} size={18} />
            </GlassHintIconButton>
            <GlassHintIconButton hint="ปิดหน้าต่าง" ariaLabel="ปิด" onClick={close}>
              <LucideGlyph icon={UiIcons.close} size={20} />
            </GlassHintIconButton>
          </div>
        </header>

        <div
          ref={viewportRef}
          className={`relative min-h-0 flex-1 ${pdfReady ? "pt-12" : ""} ${
            image && scale > 1 ? "cursor-grab active:cursor-grabbing" : ""
          }`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {pdfReady ? (
            <PdfCanvasViewer bytes={pdfBytes} zoom={scale} startPage={startPage} />
          ) : (
            <div className="flex size-full items-center justify-center bg-canvas/35 p-2 sm:p-4">
              <div
                className="spring will-change-transform"
                style={{
                  transform: image ? `translate(${pan.x}px, ${pan.y}px) scale(${scale})` : undefined,
                  transformOrigin: "center center",
                }}
              >
                {image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={url}
                    alt={fileName}
                    draggable={false}
                    className="max-h-[min(78dvh,48rem)] max-w-[min(90vw,46rem)] select-none object-contain"
                  />
                ) : null}
              </div>
            </div>
          )}
        </div>
        {!pdfReady ? (
          <footer className="flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-line px-3 py-2 text-center text-xs text-muted sm:px-4">
            <span>ลูกกลิ้งซูม ลากเมื่อซูม ปุ่ม + − หรือ 0 รีเซ็ต</span>
          </footer>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

export function ImportQuoteDocumentPreview({
  blob,
  mimeType,
  fileName,
  className = "h-40 w-32",
  cacheKey,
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
  purchase,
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
  /** ลบเอกสารนี้จากกลุ่ม (ปุ่มถังขยะมุมขวาบน) */
  onRemove?: () => void;
  /** บันทึกเฉพาะใบนี้ลง Google Sheet / Drive */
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
  /** สร้างใบ PO — ไอคอนรถเข็นมุมบน thumbnail (ก่อนเมฆบันทึกชีต) */
  purchase?: {
    state: "none" | "partial" | "full";
    disabled?: boolean;
    onClick: () => void;
  };
}) {
  const [expanded, setExpanded] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [confirmUnsync, setConfirmUnsync] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [startPage, setStartPage] = useState(1);
  const [pageReady, setPageReady] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const supplierSlot = bundledSupplierSlot(cacheKey);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    if (!blob) {
      setUrl(null);
      setPdfBytes(null);
      return;
    }
    const pdfFile = isPdf(mimeType, fileName);
    const source =
      pdfFile && blob.type !== "application/pdf" ? new Blob([blob], { type: "application/pdf" }) : blob;
    const next = URL.createObjectURL(source);
    setUrl(next);
    if (pdfFile) {
      void source.arrayBuffer().then(setPdfBytes);
    } else {
      setPdfBytes(null);
    }
    return () => URL.revokeObjectURL(next);
  }, [blob, fileName, mimeType]);

  useEffect(() => {
    if (!pdfBytes || supplierSlot == null) {
      setStartPage(1);
      setPageReady(Boolean(pdfBytes) || supplierSlot == null);
      return;
    }
    setPageReady(false);
    let cancelled = false;
    void quotationStartPages(pdfBytes).then((pages) => {
      if (cancelled) return;
      setStartPage(pages[supplierSlot] ?? 1);
      setPageReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [pdfBytes, supplierSlot]);

  const pdf = isPdf(mimeType, fileName);
  const image = isImage(mimeType);

  const purchaseHint =
    purchase?.state === "full"
      ? "สร้างใบ PO ครบแล้ว"
      : purchase?.state === "partial"
        ? "สร้างใบ PO ที่เหลือ"
        : "สร้างใบ PO";
  const purchaseLocked =
    purchase?.state === "full" && process.env.NODE_ENV !== "development";

  const thumbChrome = sheetSynced || onSync || purchase || (onRemove && url) ? (
    <div className="relative z-10 mb-1 flex h-8 items-center justify-end gap-0.5 overflow-visible">
      {purchase ? (
        <GlassHint hint={purchaseHint}>
          <button
            type="button"
            className={`glass-btn flex size-8 items-center justify-center rounded-lg touch-manipulation disabled:opacity-40 ${focusRing}`}
            aria-label={purchaseHint}
            disabled={purchase.disabled || purchaseLocked}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              if (!purchase.disabled && !purchaseLocked) purchase.onClick();
            }}
          >
            <LucideGlyph
              icon={UiIcons.docPo}
              size={14}
              className={purchase.state === "full" ? "text-muted" : "text-[var(--emerald-ink)]"}
            />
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
      {onRemove && url ? (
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
            <LucideGlyph icon={UiIcons.trash} size={14} className="text-[var(--color-destructive)]" />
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
        <button
          type="button"
          className={`group/thumb spring absolute inset-0 flex flex-col overflow-hidden rounded-xl border border-line bg-white touch-manipulation ${focusRing}`}
          onClick={() => (url ? setExpanded(true) : undefined)}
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
        {pdf && pdfBytes && pageReady ? (
          <PdfCanvasThumbnail
            bytes={pdfBytes}
            cacheKey={cacheKey ? `${cacheKey}:p${startPage}` : undefined}
            maxCssWidth={200}
            pageNumber={startPage}
            className="size-full"
          />
        ) : null}
        {!url ? (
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
      {expanded && url && portalReady ? (
        <DocumentLightbox
          url={url}
          fileName={fileName}
          image={image}
          pdf={pdf}
          pdfBytes={pdfBytes}
          startPage={startPage}
          onClose={() => setExpanded(false)}
        />
      ) : null}
    </>
  );
}