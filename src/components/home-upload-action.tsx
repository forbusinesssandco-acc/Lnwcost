"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { useApp } from "@/components/app-state";
import dynamic from "next/dynamic";
import { UiIcons } from "@/components/icons";
import { IconActionButton } from "@/components/ui-surface";
import { selectedFiles } from "@/lib/capture-file-picker";
import type { CaptureBatchProgress } from "@/lib/capture-ingest";
import { ANYDOC_ACCEPT } from "@/lib/anydoc/formats-client";
import type { SourceKind } from "@/types/procurement";

const CameraCaptureOverlay = dynamic(
  () => import("@/components/camera-capture-overlay").then((m) => ({ default: m.CameraCaptureOverlay })),
  { ssr: false },
);

export function HomeUploadAction({
  onError,
  onProgress,
  onComplete,
  onRegisterCancel,
}: {
  onError?: (message: string) => void;
  onProgress?: (jobId: string, progress: CaptureBatchProgress | null) => void;
  onComplete?: (ids: string[], removedQueueIds: string[]) => void;
  onRegisterCancel?: (jobId: string, cancel: () => void) => void;
}) {
  const app = useApp();
  const uploadFileInputId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const jobSeq = useRef(0);
  const jobProgressRef = useRef(new Map<string, CaptureBatchProgress>());

  async function onPick(files: File[]) {
    if (files.length === 0) return;
    void import("@/components/home-import-stack");
    const jobId = `upload-${++jobSeq.current}`;
    const abort = new AbortController();
    const initial: CaptureBatchProgress = {
      index: 0,
      total: files.length,
      percent: 0,
      fileName: files[0]!.name,
      status: "processing",
      step: "เตรียมไฟล์",
    };
    jobProgressRef.current.set(jobId, initial);
    onProgress?.(jobId, initial);
    onRegisterCancel?.(jobId, () => {
      if (abort.signal.aborted) return;
      abort.abort();
      const last = jobProgressRef.current.get(jobId);
      if (!last) return;
      const cancelling: CaptureBatchProgress = {
        ...last,
        status: "cancelling",
        step: "กำลังยกเลิก",
        creepCap: undefined,
      };
      jobProgressRef.current.set(jobId, cancelling);
      onProgress?.(jobId, cancelling);
    });
    let cancelled = false;
    try {
      const { captureBatchMessage, ingestCaptureFiles } = await import("@/lib/capture-ingest");
      const batch = await ingestCaptureFiles(
        files,
        {
          accountId: app.accountId,
          online: app.online,
          consent: app.consent,
          signedIn: app.signedIn,
          visionConfigured: app.visionConfigured,
        },
        (progress) => {
          jobProgressRef.current.set(jobId, progress);
          onProgress?.(jobId, progress);
        },
        abort.signal,
      );
      cancelled = Boolean(batch.cancelled);
      if (cancelled) return;
      if (batch.ids.length === 0) {
        const notice = captureBatchMessage(batch);
        if (notice) onError?.(notice);
        return;
      }
      if (batch.errors.length > 0) onError?.(captureBatchMessage(batch));
      await app.refreshQueue();
      onComplete?.(batch.ids, batch.removedQueueIds);
    } catch (error) {
      if (abort.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) {
        cancelled = true;
        return;
      }
      throw error;
    } finally {
      const last = jobProgressRef.current.get(jobId);
      jobProgressRef.current.delete(jobId);
      if (cancelled) return;
      if (last && (last.status === "done" || last.status === "error")) return;
      onProgress?.(jobId, null);
    }
  }

  return (
    <>
      <input
        ref={fileRef}
        id={uploadFileInputId}
        name="lnw-home-capture-upload"
        className="sr-only"
        tabIndex={-1}
        aria-label="เลือกไฟล์เพื่อนำเข้า"
        type="file"
        multiple
        accept={`image/*,${ANYDOC_ACCEPT}`}
        onChange={(event) => {
          const files = selectedFiles(event.target.files);
          event.target.value = "";
          if (files.length > 0) void onPick(files);
        }}
      />
      <IconActionButton
        emphasis
        icon={UiIcons.uploadFile}
        iconClassName="text-emerald"
        label="อัปโหลดไฟล์"
        className="home-bento-action-btn"
        aria-controls={uploadFileInputId}
        onClick={() => fileRef.current?.click()}
      />
    </>
  );
}

/** ถ่ายรูปบิล — พฤติกรรมเดียวกับหน้าอัปโหลด (ไปตรวจยอดทันที) */
export function HomeCameraAction({
  onError,
}: {
  onError?: (message: string) => void;
}) {
  const app = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  async function take(file: File, source: SourceKind) {
    setBusy(true);
    try {
      const { ingestCaptureFile } = await import("@/lib/capture-ingest");
      const result = await ingestCaptureFile(file, source, {
        accountId: app.accountId,
        online: app.online,
        consent: app.consent,
        signedIn: app.signedIn,
        visionConfigured: app.visionConfigured,
      });
      if (!result.ok) {
        onError?.(result.message);
        return;
      }
      await app.refreshQueue();
      router.push(`/review?id=${encodeURIComponent(result.id)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <IconActionButton
        disabled={busy}
        icon={UiIcons.camera}
        iconClassName="text-amber"
        label={busy ? "กำลังประมวลผล…" : "ถ่ายรูป"}
        className="home-bento-action-btn"
        onClick={() => setCameraOpen(true)}
      />
      {cameraOpen ? (
        <CameraCaptureOverlay
          open={cameraOpen}
          onDismiss={() => setCameraOpen(false)}
          onError={onError}
          onCapture={(file) => take(file, "camera")}
        />
      ) : null}
    </>
  );
}