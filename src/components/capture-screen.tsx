"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useApp } from "@/components/app-state";
import { ConsentSwitches } from "@/components/consent-switches";
import { CaptureFormatHints } from "@/components/capture-format-hints";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { Button, Card, PageHeader } from "@/components/ui";
import { emptyDraft } from "@/lib/draft";
import { bufferToBase64, sha256Hex } from "@/lib/hash";
import { compressImage } from "@/lib/image";
import { getQueueItem, putQueueItem, queueId } from "@/lib/offline/db";
import { parseTabular } from "@/lib/parse/tabular";
import type { DraftDocument, SourceKind } from "@/types/procurement";

async function tableRows(bytes: ArrayBuffer): Promise<string[][]> {
  const XLSX = await import("xlsx");
  const workbook = XLSX.read(bytes, { type: "array" });
  const name = workbook.SheetNames[0];
  if (!name) return [];
  const sheet = workbook.Sheets[name];
  if (!sheet) return [];
  const rows = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(sheet, {
    header: 1,
    raw: false,
    defval: "",
  });
  return rows.map((row) => row.map((cell) => String(cell ?? "")));
}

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
      let blob: Blob = file;
      let mime = file.type || "application/octet-stream";
      if (mime.startsWith("image/") || source === "camera" || source === "image") {
        try {
          const compressed = await compressImage(file);
          blob = compressed.blob;
          mime = compressed.mediaType;
          source = source === "camera" ? "camera" : "image";
        } catch {
          setMessage("เปิดรูปนี้ไม่ได้ ลองบันทึกเป็น JPG หรือ PNG");
          return;
        }
      }
      const bytes = await blob.arrayBuffer();
      const hash = await sha256Hex(bytes);
      const id = queueId(app.accountId, hash);
      const existing = await getQueueItem(id);
      if (existing) {
        router.push(`/review?id=${encodeURIComponent(id)}`);
        return;
      }
      const draft: DraftDocument = emptyDraft(hash, source);
      if (source === "xlsx" || source === "csv") {
        const parsed = parseTabular(await tableRows(bytes));
        draft.lines = parsed.lines;
        draft.note = parsed.warnings.join(" ");
      } else if (source === "pdf") {
        if (!app.online) {
          draft.note = "ออฟไลน์อยู่ จะแปลง PDF เมื่อเชื่อมต่อ โดยไม่ใช้ AI";
        } else {
          const response = await fetch("/api/convert/pdf", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ dataBase64: bufferToBase64(bytes) }),
          });
          const data = (await response.json().catch(() => ({}))) as {
            error?: string;
            lines?: DraftDocument["lines"];
            warnings?: string[];
          };
          if (!response.ok) draft.note = data.error ?? "แปลง PDF ไม่สำเร็จ";
          else {
            draft.lines = data.lines ?? [];
            draft.note = (data.warnings ?? []).join(" ");
          }
        }
      } else if (!app.consent.ocr) {
        draft.note = "ยังไม่เปิดการอ่านรูปด้วย AI กรอกรายการเองได้ หรือเปิดสวิตช์แล้วส่งใหม่";
      } else if (!app.online) {
        draft.note = "ออฟไลน์อยู่ จะอ่านรูปเมื่อเชื่อมต่อ เพราะคุณเปิดความยินยอมแล้ว";
      } else {
        const response = await fetch("/api/extract", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            consent: { ocr: true },
            mediaType: "image/jpeg",
            dataBase64: bufferToBase64(bytes),
          }),
        });
        const data = (await response.json().catch(() => ({}))) as {
          error?: string;
          supplierName?: string;
          docType?: "quote" | "bill";
          docNumber?: string;
          vatMode?: DraftDocument["vatMode"];
          billDiscount?: string;
          statedTotal?: string;
          lines?: { name: string; quantity: string; unit: string; amount: string; freeQuantity?: string }[];
        };
        if (!response.ok) draft.note = data.error ?? "อ่านรูปไม่สำเร็จ";
        else {
          draft.supplierName = data.supplierName ?? "";
          draft.docType = data.docType ?? "bill";
          draft.docNumber = data.docNumber ?? "";
          draft.vatMode = data.vatMode ?? "exclusive";
          draft.billDiscount = data.billDiscount ?? "0";
          draft.statedTotal = data.statedTotal ?? "0";
          draft.lines = (data.lines ?? []).map((line, index) => ({
            rowId: `ocr-${index + 1}`,
            name: line.name,
            quantity: line.quantity || "0",
            unit: line.unit || "หน่วย",
            amount: String(line.amount ?? "0").replace(/,/g, ""),
            freeQuantity: line.freeQuantity || "0",
            isFreeGift: false,
          }));
        }
      }
      await putQueueItem({
        id,
        accountId: app.accountId,
        hash,
        status: "queued",
        fileName: file.name,
        mimeType: mime,
        blob,
        draft,
        updatedAt: new Date().toISOString(),
      });
      router.push(`/review?id=${encodeURIComponent(id)}`);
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
      <input ref={cameraRef} className="sr-only" type="file" accept="image/*" capture="environment" onChange={(event) => {
        const file = event.target.files?.[0];
        if (file) void take(file, "camera");
      }} />
      <input ref={fileRef} className="sr-only" type="file" accept="image/*,.pdf,.xlsx,.xls,.csv,application/pdf,text/csv" onChange={(event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        const name = file.name.toLowerCase();
        const source: SourceKind = name.endsWith(".pdf") ? "pdf" : name.endsWith(".csv") ? "csv" : name.endsWith(".xlsx") || name.endsWith(".xls") ? "xlsx" : "image";
        void take(file, source);
      }} />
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
