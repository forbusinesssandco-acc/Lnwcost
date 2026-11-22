"use client";

import { useRef, useState } from "react";
import { useApp } from "@/components/app-state";
import { CaptureFormatHints } from "@/components/capture-format-hints";
import { ConsentSwitches } from "@/components/consent-switches";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { Button, Card } from "@/components/ui";
import { selectedFiles } from "@/lib/capture-file-picker";
import { captureBatchMessage, ingestCaptureFile, ingestCaptureFiles, ingestManualQuote } from "@/lib/capture-ingest";
import { ANYDOC_ACCEPT } from "@/lib/anydoc/formats-client";
import type { SourceKind } from "@/types/procurement";

export function QuickCaptureCard({ onQueued, bare = false }: { onQueued: (queueId: string) => void; bare?: boolean }) {
  const Shell = bare ? "div" : Card;
  const app = useApp();
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);

  async function run(file: File | null, source: SourceKind) {
    if (!file && source !== "manual") return;
    setBusy(true);
    setMessage("");
    try {
      if (source === "manual") {
        const id = await ingestManualQuote(app.accountId, "quote");
        await app.refreshQueue();
        onQueued(id);
        return;
      }
      const result = await ingestCaptureFile(file!, source, {
        accountId: app.accountId,
        online: app.online,
        consent: app.consent,
      });
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      await app.refreshQueue();
      onQueued(result.id);
    } finally {
      setBusy(false);
      if (cameraRef.current) cameraRef.current.value = "";
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function runMany(files: File[]) {
    if (files.length === 0) return;
    setBusy(true);
    setMessage("");
    try {
      const batch = await ingestCaptureFiles(files, {
        accountId: app.accountId,
        online: app.online,
        consent: app.consent,
      });
      const notice = captureBatchMessage(batch);
      if (notice) setMessage(notice);
      if (batch.ids.length === 0) return;
      await app.refreshQueue();
      onQueued(batch.ids[batch.ids.length - 1]!);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <Shell className="space-y-3">
      <h2 className="font-normal">ขั้นที่ 1 — นำเข้าหรือสร้างใบเสนอราคา</h2>
      <p className="text-sm text-muted">รูปใช้ AI เมื่อเปิดยินยอม เอกสารสำนักงานแปลงด้วย anydoc (ไม่ใช้ AI OCR)</p>
      <input
        ref={cameraRef}
        className="sr-only"
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void run(file, "camera");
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
          if (files.length > 0) void runMany(files);
        }}
      />
      <div className="grid grid-cols-2 gap-3">
        <Button disabled={busy} onClick={() => cameraRef.current?.click()} className="inline-flex items-center justify-center gap-2">
          <LucideGlyph icon={UiIcons.camera} size={20} />
          {busy ? "กำลังประมวลผล…" : "ถ่ายรูป"}
        </Button>
        <Button variant="quiet" disabled={busy} onClick={() => fileRef.current?.click()} className="inline-flex items-center justify-center gap-2">
          <LucideGlyph icon={UiIcons.uploadFile} size={20} />
          อัปโหลดไฟล์
        </Button>
      </div>
      <Button variant="quiet" disabled={busy} onClick={() => void run(null, "manual")}>
        สร้างใบเสนอราคาว่าง
      </Button>
      <CaptureFormatHints />
      {busy ? <p className="text-center text-sm text-muted">กำลังเตรียมหน้าตรวจยอด…</p> : null}
      {message ? (
        <p className="glass-chip rounded-2xl p-3 text-sm text-amber">{message}</p>
      ) : null}
      <button
        type="button"
        className="min-h-11 w-full text-left text-sm text-muted underline-offset-2 hover:underline"
        onClick={() => setConsentOpen((open) => !open)}
      >
        {consentOpen ? "ซ่อนความยินยอม AI" : "ความยินยอม AI"}
      </button>
      {consentOpen ? <ConsentSwitches consent={app.consent} onChange={app.setConsent} /> : null}
    </Shell>
  );
}