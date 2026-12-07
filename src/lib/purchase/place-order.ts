import { ensureCompanies } from "@/lib/companies/store";
import { detachOwnCompany } from "@/lib/companies/own-party";
import { normalizeFlexibleDate } from "@/lib/dates";
import { purchaseBundleFolderName } from "@/lib/purchase/documents";
import { formatPurchaseQty, parsePurchaseQty } from "@/lib/purchase/qty";
import { getQueueItem } from "@/lib/offline/db";

export type PlacePurchaseLine = { id: string; quantity: string };

export type PlaceProgressHooks = {
  onProgress: (percent: number, step: string) => void;
  signal?: AbortSignal;
};

export type PlacePurchaseInput = {
  spreadsheetId: string;
  sourceDocId: string;
  sourceLineIds: string[];
  queueId?: string;
  quoteDriveFileId?: string;
  quoteNumber: string;
  poNumber: string;
  purchasedAtRaw: string;
  includeVat: boolean;
  sellerName: string;
  lines: PlacePurchaseLine[];
  pdfBytes: Uint8Array;
  /** ซื้อครบทั้งใบและจำนวนตรงกับใบเสนอ — ไม่ส่ง itemRowIds */
  purchaseState: "none" | "partial" | "full";
  sourceQtyByRowId: Record<string, string>;
  hooks?: PlaceProgressHooks;
};

export type PlacePurchaseResult =
  | {
      ok: true;
      folderUrl: string;
      folderName: string;
      scope: string;
      lineCount: number;
      unchanged: boolean;
      purchaseId?: string;
      poFile?: { id: string; url: string };
    }
  | { ok: false; error: string; cancelled?: boolean };

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("ยกเลิก", "AbortError");
}

async function uploadBytesToFolder(
  bytes: Uint8Array,
  fileName: string,
  folderId: string,
  signal?: AbortSignal,
): Promise<{ ok: boolean; id?: string; url?: string }> {
  const body = new FormData();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  body.set("file", new Blob([copy], { type: "application/pdf" }), fileName);
  body.set("folderId", folderId);
  const response = await fetch("/api/drive/upload", { method: "POST", body, signal });
  const data = (await response.json().catch(() => ({}))) as { id?: string; url?: string };
  return { ok: response.ok && Boolean(data.id && data.url), id: data.id, url: data.url };
}

async function uploadQuoteBlob(file: Blob, fileName: string, folderId: string, signal?: AbortSignal): Promise<boolean> {
  const body = new FormData();
  body.set("file", file, fileName || "upload");
  body.set("folderId", folderId);
  const response = await fetch("/api/drive/upload", { method: "POST", body, signal });
  const data = (await response.json().catch(() => ({}))) as { id?: string; url?: string };
  return response.ok && Boolean(data.id && data.url);
}

async function ensureQuoteOnSheet(
  spreadsheetId: string,
  queueId: string,
  docId: string,
  signal?: AbortSignal,
): Promise<string | null> {
  throwIfAborted(signal);
  const history = await fetch(
    `/api/sheets/history?spreadsheetId=${encodeURIComponent(spreadsheetId)}&view=ids`,
    { signal },
  );
  if (history.ok) {
    const data = (await history.json().catch(() => ({}))) as { quotes?: { docId?: string }[] };
    const onSheet = (data.quotes ?? []).some((row) => (row.docId ?? "").trim() === docId);
    if (onSheet) return null;
  }
  const item = await getQueueItem(queueId);
  if (!item) return "ไม่พบใบนี้ในรายการนำเข้า";
  const companies = await ensureCompanies(true);
  const draft = detachOwnCompany(item.draft, companies);
  throwIfAborted(signal);
  const response = await fetch("/api/sheets/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spreadsheetId, drafts: [draft] }),
    signal,
  });
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    results?: { docId: string; ok: boolean; error?: string }[];
  };
  const result = data.results?.find((row) => row.docId === docId);
  if (!response.ok || result?.ok !== true) {
    return result?.error ?? data.error ?? "บันทึกใบลงชีตไม่สำเร็จ";
  }
  const { invalidateSpreadsheetClientCache } = await import("@/lib/sheets/client-fetch-cache");
  invalidateSpreadsheetClientCache(spreadsheetId);
  return null;
}

export async function rollbackPlacedPurchase(options: {
  spreadsheetId: string;
  bundleFolderId?: string;
  purchaseId?: string;
}): Promise<void> {
  if (options.purchaseId) {
    await fetch("/api/sheets/purchase", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        spreadsheetId: options.spreadsheetId,
        purchaseId: options.purchaseId,
      }),
    }).catch(() => undefined);
  }
  if (options.bundleFolderId) {
    await fetch(`/api/drive/folder?folderId=${encodeURIComponent(options.bundleFolderId)}`, {
      method: "DELETE",
    }).catch(() => undefined);
  }
}

export async function placePurchaseFromPo(input: PlacePurchaseInput): Promise<PlacePurchaseResult> {
  const { hooks } = input;
  const signal = hooks?.signal;
  const progress = (percent: number, step: string) => hooks?.onProgress(percent, step);
  let bundleFolderId: string | undefined;
  let purchaseId: string | undefined;

  try {
    progress(2, "เตรียมสั่งซื้อ");
    throwIfAborted(signal);

    const purchasedAt = normalizeFlexibleDate(input.purchasedAtRaw);
    if (!purchasedAt) return { ok: false, error: "ใส่วันที่เอกสารเป็น วว-ดด-ปปปป" };

    const activeLines = input.lines.filter((line) => line.id && parsePurchaseQty(line.quantity) > 0);
    if (activeLines.length === 0) return { ok: false, error: "ใส่รายการอย่างน้อย 1 แถว" };

    progress(10, "ตรวจข้อมูลบนชีต");
    if (input.queueId) {
      const sheetError = await ensureQuoteOnSheet(input.spreadsheetId, input.queueId, input.sourceDocId, signal);
      if (sheetError) return { ok: false, error: sheetError };
    }

    progress(18, "สร้างโฟลเดอร์ใน Drive");
    throwIfAborted(signal);
    const folderName = purchaseBundleFolderName(input.poNumber, input.sellerName, input.quoteNumber);
    const folderResponse = await fetch("/api/drive/folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: folderName }),
      signal,
    });
    const folderData = (await folderResponse.json().catch(() => ({}))) as {
      error?: string;
      id?: string;
      url?: string;
    };
    if (!folderResponse.ok || !folderData.id || !folderData.url) {
      return { ok: false, error: folderData.error ?? "สร้างโฟลเดอร์ไม่สำเร็จ" };
    }
    bundleFolderId = folderData.id;
    const bundleFolderUrl = folderData.url;

    progress(38, "อัปโหลด PDF ใบสั่งซื้อ");
    throwIfAborted(signal);
    const poUpload = await uploadBytesToFolder(input.pdfBytes, `${input.poNumber}.pdf`, bundleFolderId, signal);

    progress(55, "เก็บไฟล์ใบเสนอราคา");
    throwIfAborted(signal);
    if (input.quoteDriveFileId) {
      await fetch("/api/drive/copy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileId: input.quoteDriveFileId,
          parentFolderId: bundleFolderId,
          name: input.quoteNumber ? `ใบเสนอราคา ${input.quoteNumber}` : undefined,
        }),
        signal,
      });
    } else if (input.queueId) {
      const queued = await getQueueItem(input.queueId);
      const file = queued?.blob ?? queued?.previewBlob;
      if (queued && file) {
        await uploadQuoteBlob(file, queued.fileName || "quote.pdf", bundleFolderId, signal);
      }
    }

    progress(78, "บันทึก purchases และ purchase_lines");
    throwIfAborted(signal);

    const activeIds = activeLines.map((line) => line.id);
    const allSource = input.sourceLineIds.filter(Boolean);
    const qtyUnchanged = activeIds.every((id) => {
      const line = activeLines.find((row) => row.id === id);
      if (!line) return true;
      const sourceQty = input.sourceQtyByRowId[id] ?? "1";
      return formatPurchaseQty(parsePurchaseQty(line.quantity)) === formatPurchaseQty(parsePurchaseQty(sourceQty));
    });
    const buyingAll =
      allSource.length > 0 &&
      allSource.every((id) => activeIds.includes(id)) &&
      activeIds.length === allSource.length;
    const itemQty = Object.fromEntries(activeLines.map((line) => [line.id, line.quantity]));
    const wholeDoc = buyingAll && qtyUnchanged && input.purchaseState === "none";

    const response = await fetch("/api/sheets/purchase", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        spreadsheetId: input.spreadsheetId,
        docId: input.sourceDocId,
        purchasedAt,
        itemRowIds: wholeDoc ? undefined : activeIds,
        itemQty: wholeDoc ? undefined : itemQty,
        includeVat: input.includeVat,
        poNumber: input.poNumber,
        folderUrl: bundleFolderUrl,
      }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      error?: string;
      purchaseId?: string;
      unchanged?: boolean;
      duplicate?: boolean;
      scope?: string;
      lineCount?: number;
    };
    if (!response.ok) {
      await rollbackPlacedPurchase({ spreadsheetId: input.spreadsheetId, bundleFolderId });
      return { ok: false, error: data.error ?? "บันทึกการซื้อไม่สำเร็จ" };
    }

    if (data.purchaseId) purchaseId = data.purchaseId;

    progress(100, "บันทึกครบแล้ว");

    return {
      ok: true,
      folderUrl: bundleFolderUrl,
      folderName,
      scope: data.scope ?? "selected_lines",
      lineCount: data.lineCount ?? activeIds.length,
      unchanged: Boolean(data.unchanged || data.duplicate),
      purchaseId,
      poFile: poUpload.ok && poUpload.id && poUpload.url ? { id: poUpload.id, url: poUpload.url } : undefined,
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      await rollbackPlacedPurchase({
        spreadsheetId: input.spreadsheetId,
        bundleFolderId,
        purchaseId,
      });
      return { ok: false, error: "", cancelled: true };
    }
    throw error;
  }
}