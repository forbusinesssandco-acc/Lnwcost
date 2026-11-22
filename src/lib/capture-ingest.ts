import { emptyDraft } from "@/lib/draft";
import { bufferToBase64, sha256Hex } from "@/lib/hash";
import { compressImage } from "@/lib/image";
import { getQueueItem, putQueueItem, queueId } from "@/lib/offline/db";
import { parseTabular } from "@/lib/parse/tabular";
import type { AiConsent } from "@/types/procurement";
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

export type IngestContext = {
  accountId: string;
  online: boolean;
  consent: AiConsent;
};

export type IngestResult =
  | { ok: true; id: string; existing: boolean }
  | { ok: false; message: string };

export async function ingestCaptureFile(
  file: File,
  source: SourceKind,
  ctx: IngestContext,
): Promise<IngestResult> {
  let blob: Blob = file;
  let mime = file.type || "application/octet-stream";
  if (mime.startsWith("image/") || source === "camera" || source === "image") {
    try {
      const compressed = await compressImage(file);
      blob = compressed.blob;
      mime = compressed.mediaType;
      source = source === "camera" ? "camera" : "image";
    } catch {
      return { ok: false, message: "เปิดรูปนี้ไม่ได้ ลองอัปโหลดเป็น JPG หรือ PNG" };
    }
  }
  const bytes = await blob.arrayBuffer();
  const hash = await sha256Hex(bytes);
  const id = queueId(ctx.accountId, hash);
  const existing = await getQueueItem(id);
  if (existing) return { ok: true, id, existing: true };

  const draft: DraftDocument = emptyDraft(hash, source);
  if (source === "xlsx" || source === "csv") {
    const parsed = parseTabular(await tableRows(bytes));
    draft.lines = parsed.lines;
    draft.note = parsed.warnings.join(" ");
  } else if (source === "pdf") {
    if (!ctx.online) {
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
  } else if (!ctx.consent.ocr) {
    draft.note = "ยังไม่เปิดการอ่านรูปด้วย AI กรอกรายการเองได้ หรือเปิดสวิตช์แล้วส่งใหม่";
  } else if (!ctx.online) {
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
    accountId: ctx.accountId,
    hash,
    status: "queued",
    fileName: file.name,
    mimeType: mime,
    blob,
    draft,
    updatedAt: new Date().toISOString(),
  });
  return { ok: true, id, existing: false };
}

export async function ingestManualQuote(accountId: string, docType: "quote" | "bill" = "quote"): Promise<string> {
  const hash = await sha256Hex(new TextEncoder().encode(`manual:${crypto.randomUUID()}`));
  const id = queueId(accountId, hash);
  const draft = emptyDraft(hash, "manual");
  draft.docType = docType;
  draft.lines = [
    {
      rowId: "line-1",
      name: "",
      quantity: "1",
      unit: "ชิ้น",
      amount: "0",
      freeQuantity: "0",
      isFreeGift: false,
    },
  ];
  await putQueueItem({
    id,
    accountId,
    hash,
    status: "queued",
    fileName: "",
    mimeType: "",
    draft,
    updatedAt: new Date().toISOString(),
  });
  return id;
}

export function sourceFromFileName(name: string): SourceKind {
  const lower = name.toLowerCase();
  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".csv")) return "csv";
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) return "xlsx";
  return "image";
}