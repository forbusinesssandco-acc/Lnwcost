"use client";

import { useRef, useState } from "react";
import { useApp } from "@/components/app-state";
import { UiIcons } from "@/components/icons";
import { IconActionButton } from "@/components/ui";
import { selectedFiles } from "@/lib/capture-file-picker";
import {
  captureBatchMessage,
  ingestCaptureFiles,
  type CaptureBatchProgress,
} from "@/lib/capture-ingest";
import { ANYDOC_ACCEPT } from "@/lib/anydoc/formats-client";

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
        label={busy ? "กำลังประมวลผล…" : "อัปโหลด"}
        onClick={() => fileRef.current?.click()}
      />
    </>
  );
}