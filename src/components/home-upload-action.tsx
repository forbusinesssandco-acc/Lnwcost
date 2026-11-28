"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useApp } from "@/components/app-state";
import { CameraCaptureOverlay } from "@/components/camera-capture-overlay";
import { UiIcons } from "@/components/icons";
import { IconActionButton } from "@/components/ui";
import { selectedFiles } from "@/lib/capture-file-picker";
import {
  captureBatchMessage,
  ingestCaptureFile,
  ingestCaptureFiles,
  type CaptureBatchProgress,
} from "@/lib/capture-ingest";
import { ANYDOC_ACCEPT } from "@/lib/anydoc/formats-client";
import type { SourceKind } from "@/types/procurement";

export function HomeUploadAction({
  onError,
  onProgress,
  onComplete,
}: {
  onError?: (message: string) => void;
  onProgress?: (progress: CaptureBatchProgress | null) => void;
  onComplete?: (ids: string[]) => void;
}) {
  const app = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function onPick(files: File[]) {
    if (files.length === 0) return;
    setBusy(true);
    onProgress?.({
      index: 0,
      total: files.length,
      percent: 0,
      fileName: files[0]!.name,
      status: "processing",
      step: "เตรียมไฟล์",
    });
    try {
      const batch = await ingestCaptureFiles(
        files,
        {
          accountId: app.accountId,
          online: app.online,
          consent: app.consent,
        },
        (progress) => onProgress?.(progress),
      );
      if (batch.ids.length === 0) {
        const notice = captureBatchMessage(batch);
        if (notice) onError?.(notice);
        return;
      }
      if (batch.errors.length > 0) onError?.(captureBatchMessage(batch));
      await app.refreshQueue();
      onComplete?.(batch.ids);
    } finally {
      onProgress?.(null);
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <>
      <input
        ref={fileRef}
        className="sr-only"
        type="file"
        multiple
        accept={`image/*,${ANYDOC_ACCEPT}`}
        onChange={(event) => {
          const files = selectedFiles(event.target.files);
          if (files.length > 0) void onPick(files);
        }}
      />
      <IconActionButton
        disabled={busy}
        icon={UiIcons.recordBill}
        iconClassName="text-emerald"
        label={busy ? "กำลังประมวลผล…" : "อัปโหลด"}
        className="home-bento-action-btn"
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
      const result = await ingestCaptureFile(file, source, {
        accountId: app.accountId,
        online: app.online,
        consent: app.consent,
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
      <CameraCaptureOverlay
        open={cameraOpen}
        onDismiss={() => setCameraOpen(false)}
        onError={onError}
        onCapture={(file) => take(file, "camera")}
      />
    </>
  );
}