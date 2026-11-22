"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Minus, Plus, RotateCcw, ZoomIn } from "lucide-react";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { PdfCanvasThumbnail, PdfCanvasViewer } from "@/components/pdf-canvas-document";
import { focusRing } from "@/components/ui";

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
  onClose,
}: {
  url: string;
  fileName: string;
  image: boolean;
  pdf: boolean;
  pdfBytes: ArrayBuffer | null;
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
            ? "h-[min(96dvh,100%)] w-[min(98vw,64rem)] max-w-full rounded-2xl bg-ink/90"
            : "glass-card h-[min(92dvh,56rem)] w-[min(96vw,52rem)] max-w-full rounded-3xl"
        }`}
      >
        <header
          className={`flex shrink-0 flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4 ${
            pdfReady ? "absolute inset-x-0 top-0 z-10 border-b border-line/40 bg-ink/70 text-canvas backdrop-blur-md" : "border-b border-line"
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
            <button
              type="button"
              aria-label="ซูมออก"
              className={`glass-btn glass-btn-quiet spring flex size-11 items-center justify-center rounded-2xl touch-manipulation disabled:opacity-40 ${focusRing}`}
              disabled={scale <= ZOOM_MIN}
              onClick={zoomOut}
            >
              <LucideGlyph icon={Minus} size={20} />
            </button>
            <button
              type="button"
              aria-label="ซูมเข้า"
              className={`glass-btn glass-btn-quiet spring flex size-11 items-center justify-center rounded-2xl touch-manipulation disabled:opacity-40 ${focusRing}`}
              disabled={scale >= ZOOM_MAX}
              onClick={zoomIn}
            >
              <LucideGlyph icon={Plus} size={20} />
            </button>
            <button
              type="button"
              aria-label="รีเซ็ตการซูม"
              className={`glass-btn glass-btn-quiet spring flex size-11 items-center justify-center rounded-2xl touch-manipulation ${focusRing}`}
              onClick={resetView}
            >
              <LucideGlyph icon={RotateCcw} size={18} />
            </button>
            <button
              type="button"
              className={`glass-btn glass-btn-quiet spring min-h-11 rounded-2xl px-3 text-sm ${focusRing}`}
              onClick={close}
            >
              ปิด
            </button>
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
            <PdfCanvasViewer bytes={pdfBytes} zoom={scale} />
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
            <span>ลูกกลิ้งซูม · ลากเมื่อซูมแล้ว · ปุ่ม + / − หรือ 0 รีเซ็ต</span>
          </footer>
        ) : (
          <footer className="absolute inset-x-0 bottom-0 z-10 border-t border-line/40 bg-ink/70 px-3 py-1.5 text-center text-xs text-canvas/90 backdrop-blur-md">
            เลื่อนดูเอกสาร · ซูมย่อขยายภาพที่วาดไว้แล้ว ·{" "}
            <a href={url} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
              เปิดในแท็บใหม่
            </a>
          </footer>
        )}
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
}: {
  blob?: Blob;
  mimeType: string;
  fileName: string;
  className?: string;
  /** Stable id for PDF thumbnail cache (e.g. queue item id). */
  cacheKey?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [portalReady, setPortalReady] = useState(false);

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

  const pdf = isPdf(mimeType, fileName);
  const image = isImage(mimeType);

  return (
    <>
      <button
        type="button"
        className={`spring relative flex shrink-0 flex-col overflow-hidden rounded-xl border border-line bg-white/40 touch-manipulation ${focusRing} ${className}`}
        onClick={() => (url ? setExpanded(true) : undefined)}
        disabled={!url}
        aria-haspopup="dialog"
        aria-expanded={expanded}
        aria-label={url ? `ขยายดูใบเสนอราคา ${fileName}` : `ไม่มีตัวอย่างภาพสำหรับ ${fileName}`}
      >
        {image && url ? (
          // eslint-disable-next-line @next/next/no-img-element -- blob preview from IndexedDB
          <img src={url} alt="" className="size-full object-cover object-top" />
        ) : null}
        {pdf && pdfBytes ? (
          <PdfCanvasThumbnail bytes={pdfBytes} cacheKey={cacheKey} maxCssWidth={200} className="size-full" />
        ) : null}
        {!url ? (
          <span className="flex size-full flex-col items-center justify-center gap-2 px-2 text-center text-xs text-muted">
            <LucideGlyph icon={UiIcons.filePdf} size={28} />
            <span className="line-clamp-2">{fileName}</span>
          </span>
        ) : null}
        {url ? (
          <span
            className="pointer-events-none absolute inset-0 flex items-center justify-center bg-ink/10"
            aria-hidden
          >
            <LucideGlyph icon={ZoomIn} size={28} className="text-ink/35" />
          </span>
        ) : null}
      </button>

      {expanded && url && portalReady ? (
        <DocumentLightbox
          url={url}
          fileName={fileName}
          image={image}
          pdf={pdf}
          pdfBytes={pdfBytes}
          onClose={() => setExpanded(false)}
        />
      ) : null}
    </>
  );
}