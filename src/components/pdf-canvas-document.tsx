"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { rasterizePdf, renderPdfThumbnail } from "@/lib/pdf/client-render";
import {
  readStoredIssuedFormatPreviewThumb,
  rememberStoredIssuedFormatPreviewThumb,
} from "@/lib/po/issued-doc-format-preview-store";
import {
  deleteCachedPdfThumbnail,
  getCachedPdfThumbnail,
  setCachedPdfThumbnail,
  type ThumbnailShot,
} from "@/lib/pdf/thumbnail-cache";

function canvasToShot(
  canvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number,
): Promise<ThumbnailShot> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("blob"));
          return;
        }
        resolve({ url: URL.createObjectURL(blob), width: cssWidth, height: cssHeight });
      },
      "image/jpeg",
      0.84,
    );
  });
}

export function PdfCanvasThumbnail({
  bytes,
  cacheKey,
  className = "",
  maxCssWidth = 200,
  pageNumber = 1,
  persistIssuedFormatPreview = false,
  previewCacheEpoch = 0,
}: {
  bytes?: ArrayBuffer;
  cacheKey?: string;
  className?: string;
  maxCssWidth?: number;
  pageNumber?: number;
  /** เก็บ JPEG ใน IndexedDB — ใช้กับตัวอย่างรูปแบบเอกสารในตั้งค่า */
  persistIssuedFormatPreview?: boolean;
  previewCacheEpoch?: number;
}) {
  const [shot, setShot] = useState<ThumbnailShot | null>(null);
  const [failed, setFailed] = useState(false);

  const hasBytes = Boolean(bytes && bytes.byteLength > 0);

  useLayoutEffect(() => {
    if (!cacheKey) {
      queueMicrotask(() => {
        setShot(null);
        setFailed(false);
      });
      return;
    }
    queueMicrotask(() => {
      if (hasBytes || persistIssuedFormatPreview) {
        setShot(null);
        setFailed(false);
        return;
      }
      const cached = getCachedPdfThumbnail(cacheKey);
      if (cached) {
        setShot(cached);
        setFailed(false);
      } else {
        setShot(null);
        setFailed(false);
      }
    });
  }, [cacheKey, hasBytes, persistIssuedFormatPreview, previewCacheEpoch]);

  useEffect(() => {
    let cancelled = false;
    let localUrl: string | null = null;

    async function adoptShot(next: ThumbnailShot) {
      localUrl = next.url;
      if (cancelled) {
        URL.revokeObjectURL(next.url);
        return true;
      }
      if (cacheKey) setCachedPdfThumbnail(cacheKey, next);
      setShot(next);
      setFailed(false);
      return true;
    }

    void (async () => {
      if (hasBytes && cacheKey && persistIssuedFormatPreview) {
        deleteCachedPdfThumbnail(cacheKey);
      }

      if (!hasBytes) {
        if (cacheKey) {
          const cached = getCachedPdfThumbnail(cacheKey);
          if (cached && (await adoptShot(cached))) return;
        }
        // ตัวอย่างรูปแบบเอกสาร: รอ PDF แล้วเรนเดอร์ใหม่ — ไม่อ่าน JPEG เก่าใน IndexedDB (มักทำให้ thumb ดำ)
        if (!persistIssuedFormatPreview && cacheKey) {
          const stored = await readStoredIssuedFormatPreviewThumb(cacheKey).catch(() => null);
          if (stored && (await adoptShot(stored))) return;
        }
        return;
      }

      setFailed(false);

      try {
        const rendered = await renderPdfThumbnail(bytes!, maxCssWidth, pageNumber);
        if (cancelled) return;
        const jpeg = await new Promise<Blob>((resolve, reject) => {
          rendered.canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error("blob"))),
            "image/jpeg",
            0.84,
          );
        });
        if (cancelled) return;
        const next: ThumbnailShot = {
          url: URL.createObjectURL(jpeg),
          width: rendered.cssWidth,
          height: rendered.cssHeight,
        };
        if (persistIssuedFormatPreview && cacheKey) {
          rememberStoredIssuedFormatPreviewThumb(cacheKey, next, jpeg);
        }
        await adoptShot(next);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
      if (localUrl && (!cacheKey || getCachedPdfThumbnail(cacheKey)?.url !== localUrl)) {
        URL.revokeObjectURL(localUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- shot seeded from sync memory/IDB
  }, [bytes, cacheKey, hasBytes, maxCssWidth, pageNumber, persistIssuedFormatPreview, previewCacheEpoch]);

  if (failed) {
    return <span className={`flex items-center justify-center text-xs text-muted ${className}`}>PDF</span>;
  }

  if (!shot) {
    return (
      <span
        className={`flex items-center justify-center ${className}`}
        role="status"
        aria-live="polite"
        aria-label="กำลังโหลดตัวอย่างเอกสาร"
      >
        <LucideGlyph icon={UiIcons.loader} size={28} className="animate-spin text-emerald" aria-hidden />
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element -- rasterized PDF page
    <img src={shot.url} alt="" className={`object-contain object-top ${className}`} decoding="async" />
  );
}

function defaultViewerMaxCssWidth(): number {
  return Math.min(window.innerWidth * 0.92, 980);
}

export function PdfCanvasViewer({
  bytes,
  zoom,
  startPage = 1,
  maxCssWidth,
}: {
  bytes: ArrayBuffer;
  zoom: number;
  startPage?: number;
  /** ความกว้างสูงสุดของหน้า PDF (px) — ต้องใส่เมื่อหน้าต่าง overlay แคบ */
  maxCssWidth?: number;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [shots, setShots] = useState<ThumbnailShot[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    const created: string[] = [];
    queueMicrotask(() => {
      setShots([]);
      setStatus("loading");
    });
    void (async () => {
      try {
        const maxWidth = maxCssWidth ?? defaultViewerMaxCssWidth();
        const pages = await rasterizePdf(bytes, maxWidth);
        if (cancelled) return;
        const next: ThumbnailShot[] = [];
        for (const page of pages) {
          const shot = await canvasToShot(page.canvas, page.cssWidth, page.cssHeight);
          created.push(shot.url);
          next.push(shot);
        }
        if (cancelled) return;
        setShots(next);
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
      for (const url of created) URL.revokeObjectURL(url);
    };
  }, [bytes, maxCssWidth]);

  useEffect(() => {
    if (status !== "ready" || startPage <= 1) return;
    const scroller = scrollerRef.current;
    const target = scroller?.querySelector<HTMLElement>(`[data-pdf-page="${startPage}"]`);
    if (!scroller || !target) return;
    const top = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    scroller.scrollTop = top;
  }, [status, startPage, shots.length]);

  if (status === "error") {
    return <p className="p-6 text-center text-sm text-muted">แสดง PDF ไม่ได้</p>;
  }

  return (
    <div ref={scrollerRef} className="size-full overflow-auto bg-canvas p-3 sm:p-5">
      {status === "loading" ? (
        <div
          className="flex min-h-[min(72dvh,28rem)] w-full items-center justify-center"
          role="status"
          aria-live="polite"
          aria-label="กำลังวาดเอกสาร"
        >
          <LucideGlyph icon={UiIcons.loader} size={36} className="animate-spin text-emerald" aria-hidden />
        </div>
      ) : (
      <div className="mx-auto flex w-fit flex-col gap-3">
        {shots.map((shot, index) => {
          const w = Math.round(shot.width * zoom);
          const h = Math.round(shot.height * zoom);
          return (
            // eslint-disable-next-line @next/next/no-img-element -- rasterized PDF page
            <img
              key={shot.url}
              data-pdf-page={index + 1}
              src={shot.url}
              alt=""
              width={w}
              height={h}
              style={{ width: w, height: h }}
              className="pdf-canvas-page block max-h-none max-w-none shrink-0 rounded-sm border border-line/80 bg-white shadow-[0_2px_12px_rgba(58,82,120,0.12)]"
              draggable={false}
            />
          );
        })}
      </div>
      )}
    </div>
  );
}