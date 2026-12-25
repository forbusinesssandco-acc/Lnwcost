"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DocumentLightbox } from "@/components/import-quote-document-preview";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { GlassSelect } from "@/components/glass-select";
import { Button, OverlayCloseIconButton } from "@/components/ui";
import { bundledSupplierSlot, quotationStartPages } from "@/lib/pdf/client-render";
import { getQueueItem, queuePreviewBlob } from "@/lib/offline/db";
import { capturedDocTypeLabel } from "@/lib/notice-copy";
import type { PoLaunchReferenceDoc } from "@/lib/po/types";

function isPdf(mimeType: string, fileName: string): boolean {
  return mimeType === "application/pdf" || fileName.toLowerCase().endsWith(".pdf");
}

function isImage(mimeType: string): boolean {
  return mimeType.startsWith("image/");
}

function referenceDocLabel(doc: PoLaunchReferenceDoc): string {
  const kind = capturedDocTypeLabel(doc.docType === "bill" ? "bill" : "quote");
  const num = doc.docNumber?.trim();
  if (num) return `${kind} ${num}`;
  const file = doc.fileName.trim();
  return file ? `${kind} · ${file}` : kind;
}

function useReferenceDocPreview(doc: PoLaunchReferenceDoc | null) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!doc) {
      queueMicrotask(() => {
        setBlob(null);
        setLoadError("");
      });
      return;
    }
    let cancelled = false;
    queueMicrotask(() => {
      setBlob(null);
      setLoadError("");
    });

    const current = doc;
    async function load(): Promise<void> {
      const item = await getQueueItem(current.id);
      const local = item ? queuePreviewBlob(item) : undefined;
      if (local) {
        if (!cancelled) setBlob(local);
        return;
      }
      const driveId = current.driveFileId?.trim() || item?.driveFileId?.trim();
      if (!driveId) {
        if (!cancelled) setLoadError("ไม่มีไฟล์ตัวอย่างในเครื่อง เปิดจากกลุ่มนำเข้าหรืออัปโหลดใหม่");
        return;
      }
      const response = await fetch(`/api/drive/download?fileId=${encodeURIComponent(driveId)}`);
      if (!response.ok) {
        if (!cancelled) setLoadError("โหลดจาก Drive ไม่ได้");
        return;
      }
      const bytes = await response.arrayBuffer();
      const mime = current.mimeType || response.headers.get("content-type") || "application/octet-stream";
      if (!cancelled) setBlob(new Blob([bytes], { type: mime.split(";")[0] ?? mime }));
    }

    void load().catch(() => {
      if (!cancelled) setLoadError("โหลดเอกสารไม่ได้");
    });
    return () => {
      cancelled = true;
    };
  }, [doc]);

  const fileName = doc?.fileName ?? "";
  const mimeType = doc?.mimeType ?? "";
  const pdf = isPdf(mimeType, fileName);
  const image = isImage(mimeType);
  const [url, setUrl] = useState<string | null>(null);
  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [startPage, setStartPage] = useState(1);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!blob) {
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
    const source =
      pdf && blob.type !== "application/pdf" ? new Blob([blob], { type: "application/pdf" }) : blob;
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const next = URL.createObjectURL(source);
    objectUrlRef.current = next;
    queueMicrotask(() => setUrl(next));
    if (pdf) {
      void source.arrayBuffer().then((bytes) => setPdfBytes(bytes));
    } else {
      queueMicrotask(() => setPdfBytes(null));
    }
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [blob, pdf]);

  useEffect(() => {
    if (!pdfBytes || !doc?.id) {
      queueMicrotask(() => setStartPage(1));
      return;
    }
    const slot = bundledSupplierSlot(doc.id);
    if (slot == null) {
      queueMicrotask(() => setStartPage(1));
      return;
    }
    let cancelled = false;
    void quotationStartPages(pdfBytes)
      .then((pages) => {
        if (!cancelled) setStartPage(pages[slot] ?? 1);
      })
      .catch(() => {
        if (!cancelled) setStartPage(1);
      });
    return () => {
      cancelled = true;
    };
  }, [doc?.id, pdfBytes]);

  const ready = Boolean(url && (!pdf || pdfBytes));

  return { loadError, ready, url, pdfBytes, pdf, image, fileName, startPage };
}

function initialReferenceDocId(docs: PoLaunchReferenceDoc[], preferredDocId?: string): string {
  const preferred = preferredDocId?.trim();
  if (preferred && docs.some((row) => row.id === preferred)) return preferred;
  return docs[0]?.id ?? "";
}

export function PoReferenceDocumentsButton({
  docs,
  preferredDocId,
  disabled,
}: {
  docs: PoLaunchReferenceDoc[];
  /** ใบที่เปิด PO จากนั้น — แสดงก่อนใน lightbox */
  preferredDocId?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [previewLive, setPreviewLive] = useState(false);
  const [selectedId, setSelectedId] = useState(() => initialReferenceDocId(docs, preferredDocId));

  useEffect(() => {
    queueMicrotask(() => {
      setSelectedId((prev) =>
        docs.some((row) => row.id === prev) ? prev : initialReferenceDocId(docs, preferredDocId),
      );
    });
  }, [docs, preferredDocId]);

  const selected = useMemo(
    () => docs.find((row) => row.id === selectedId) ?? docs[0] ?? null,
    [docs, selectedId],
  );

  const preview = useReferenceDocPreview(previewLive ? selected : null);

  const picker =
    docs.length > 1 ? (
      <GlassSelect
        value={selectedId}
        options={docs.map((row) => ({ value: row.id, label: referenceDocLabel(row) }))}
        onChange={setSelectedId}
      />
    ) : null;

  if (docs.length === 0) return null;

  return (
    <>
      <Button
        type="button"
        variant="quiet"
        className="min-h-10 rounded-2xl px-3 text-sm"
        disabled={disabled}
        onClick={() => {
          setSelectedId(initialReferenceDocId(docs, preferredDocId));
          setPreviewLive(true);
          setOpen(true);
        }}
      >
        ดูเอกสารที่อัปโหลด
      </Button>
      {previewLive && selected && preview.ready && preview.url && !preview.loadError ? (
          <DocumentLightbox
            open={open}
            onExitComplete={() => setPreviewLive(false)}
            url={preview.url}
            fileName={preview.fileName}
            image={preview.image}
            pdf={preview.pdf}
            pdfBytes={preview.pdfBytes}
            startPage={preview.startPage}
            ariaLabel="เอกสารอ้างอิงในกลุ่ม"
            picker={picker}
            onClose={() => setOpen(false)}
          />
        ) : (
          <DismissibleOverlay
            open={open && Boolean(selected)}
            onExitComplete={() => {
              if (!open) setPreviewLive(false);
            }}
            onDismiss={() => setOpen(false)}
            zIndexClass="z-[120]"
            contentClassName="mx-auto w-full max-w-[min(28rem,calc(100%-0.5rem))]"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="เอกสารอ้างอิงในกลุ่ม"
              className="glass-card space-y-3 rounded-3xl p-4 sm:p-5"
            >
              <h2 className="font-normal">เอกสารอ้างอิงในกลุ่ม</h2>
              {picker}
              <p className="text-sm text-muted">
                {preview.loadError || "กำลังโหลดเอกสาร…"}
              </p>
              <div className="flex justify-end">
                <OverlayCloseIconButton onClick={() => setOpen(false)} />
              </div>
            </div>
          </DismissibleOverlay>
        )}
    </>
  );
}