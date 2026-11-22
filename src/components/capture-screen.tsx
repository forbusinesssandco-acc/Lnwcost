"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useApp } from "@/components/app-state";
import { ConsentSwitches } from "@/components/consent-switches";
import { CaptureFormatHints } from "@/components/capture-format-hints";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { Button, Card, PageHeader } from "@/components/ui";
import { ingestCaptureFile, sourceFromFileName } from "@/lib/capture-ingest";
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
      router.push(result.existing ? `/?id=${encodeURIComponent(result.id)}` : `/?id=${encodeURIComponent(result.id)}`);
    } finally {
      setBusy(false);
      if (cameraRef.current) cameraRef.current.value = "";
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="page-enter space-y-4">
      <PageHeader
        title="บันทึกบิล"
        lead="รูปจะถูกอ่านด้วย AI เฉพาะเมื่อเปิดสวิตช์ด้านล่าง PDF, Excel และ CSV แปลงด้วยโปรแกรม"
      />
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
        accept="image/*,.pdf,.xlsx,.xls,.csv,application/pdf,text/csv"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          void take(file, sourceFromFileName(file.name));
        }}
      />
      <div className="grid grid-cols-2 gap-3">
        <Button disabled={busy} onClick={() => cameraRef.current?.click()} className="inline-flex items-center justify-center gap-2">
          <LucideGlyph icon={UiIcons.camera} size={20} />
          {busy ? "กำลังประมวลผล…" : "ถ่ายรูป"}
        </Button>
        <Button variant="quiet" disabled={busy} onClick={() => fileRef.current?.click()} className="inline-flex items-center justify-center gap-2">
          <LucideGlyph icon={UiIcons.fileSheet} size={20} />
          นำเข้าไฟล์
        </Button>
      </div>
      <CaptureFormatHints />
      <p className="text-sm text-muted">
        <a href="/" className="underline underline-offset-2">
          ใช้วงจรครบบนหน้าหลัก
        </a>
      </p>
      {busy ? <p className="text-center text-sm text-muted">กำลังบันทึกและเตรียมหน้าตรวจยอด…</p> : null}
      {message ? (
        <Card className="status-chip-warn border">
          <p className="text-sm">{message}</p>
        </Card>
      ) : null}
      <ConsentSwitches consent={app.consent} onChange={app.setConsent} />
    </div>
  );
}