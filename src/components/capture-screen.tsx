"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useApp } from "@/components/app-state";
import { ConsentSwitches } from "@/components/consent-switches";
import { CaptureFormatHints } from "@/components/capture-format-hints";
import { UiIcons } from "@/components/icons";
import { Card, IconActionButton, PageHeader } from "@/components/ui";
import { selectedFiles } from "@/lib/capture-file-picker";
import { captureBatchMessage, ingestCaptureFile, ingestCaptureFiles } from "@/lib/capture-ingest";
import { ANYDOC_ACCEPT } from "@/lib/anydoc/formats-client";
import type { SourceKind } from "@/types/procurement";

export function CaptureScreen() {
  const app = useApp();
  const router = useRouter();
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function take(file: File, source: SourceKind) {
    setBusy(true);
    setMessage("");
    try {
      const result = await ingestCaptureFile(file, source, {
        accountId: app.accountId,
        online: app.online,
        consent: app.consent,
      });
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      await app.refreshQueue();
      router.push(`/review?id=${encodeURIComponent(result.id)}`);
    } finally {
      setBusy(false);
      if (cameraRef.current) cameraRef.current.value = "";
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function takeMany(files: File[]) {
    if (files.length === 0) return;
    setBusy(true);
    setMessage("");
    try {
      const ctx = {
        accountId: app.accountId,
        online: app.online,
        consent: app.consent,
      };
      const batch = await ingestCaptureFiles(files, ctx);
      const notice = captureBatchMessage(batch);
      if (notice) setMessage(notice);
      if (batch.ids.length === 0) return;
      await app.refreshQueue();
      if (batch.ids.length === 1) {
        router.push(`/review?id=${encodeURIComponent(batch.ids[0]!)}`);
      } else {
        router.push("/queue");
      }
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="page-enter space-y-4">
      <PageHeader title="อัปโหลดบิล" hint="ถ่ายรูปหรือเลือกไฟล์ (หลายไฟล์ได้)" icon={UiIcons.recordBill} />
      <input
        ref={cameraRef}
        className="sr-only"
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void take(file, "camera");
        }}
      />
      <input
        ref={fileRef}
        className="sr-only"
        type="file"
        multiple
        accept={`image/*,${ANYDOC_ACCEPT}`}
        onChange={(event) => {
          const files = selectedFiles(event.target.files);
          if (files.length > 0) void takeMany(files);
        }}
      />
      <div className="grid grid-cols-2 gap-3">
        <IconActionButton
          disabled={busy}
          icon={UiIcons.camera}
          label={busy ? "กำลังประมวลผล…" : "ถ่ายรูป"}
          onClick={() => cameraRef.current?.click()}
        />
        <IconActionButton
          emphasis
          disabled={busy}
          icon={UiIcons.uploadFile}
          label="อัปโหลดไฟล์"
          onClick={() => fileRef.current?.click()}
        />
      </div>
      <CaptureFormatHints />
      {busy ? <p className="text-center text-xs text-muted">เตรียมตรวจยอด…</p> : null}
      {message ? (
        <Card className="status-chip-warn border">
          <p className="text-sm">{message}</p>
        </Card>
      ) : null}
      <ConsentSwitches consent={app.consent} onChange={app.setConsent} />
    </div>
  );
}