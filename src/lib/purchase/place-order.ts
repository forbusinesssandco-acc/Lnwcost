import { ensureCompanies } from "@/lib/companies/store";
import { detachOwnCompany } from "@/lib/companies/own-party";
import { normalizeFlexibleDate } from "@/lib/dates";
import { ensureIssuedKindFolder } from "@/lib/drive/issued-kind-folder";
import { ensureSupplierQuoteFolder } from "@/lib/drive/supplier-quote-folder";
import { issuedDocDrivePdfFileName } from "@/lib/po/drive-pdf-name";
import { formatPurchaseQty, parsePurchaseQty } from "@/lib/purchase/qty";
import { getQueueItem } from "@/lib/offline/db";

export type PlacePurchaseLine = { id: string; quantity: string };
type DriveFileSnapshot = { parents: string[]; name: string; appProperties: Record<string, string> };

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
  accountId?: string;
  lines: PlacePurchaseLine[];
  pdfBytes: Uint8Array;
  /** ซื้อครบทั้งใบและจำนวนตรงกับใบเสนอ — ไม่ส่ง itemRowIds */
  purchaseState: "none" | "partial" | "full";
  sourceQtyByRowId: Record<string, string>;
  /** โฟลเดอร์ใบสั่งซื้อเมื่อผู้ใช้เลือกเอง (ข้าม ensure) */
  poFolder?: { id: string; url?: string };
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

async function uploadQuoteBlob(
  file: Blob,
  fileName: string,
  folderId: string,
  attachedPoNumber: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const body = new FormData();
  body.set("file", file, fileName || "upload");
  body.set("folderId", folderId);
  if (attachedPoNumber.trim()) body.set("attachedPoNumber", attachedPoNumber.trim());
  const response = await fetch("/api/drive/upload", { method: "POST", body, signal });
  const data = (await response.json().catch(() => ({}))) as { id?: string; url?: string };
  return response.ok && data.id && data.url ? data.id : null;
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
  purchaseId?: string;
  poFileId?: string;
  quoteUploadId?: string;
  movedQuote?: { fileId: string; snapshot: DriveFileSnapshot; operationId: string };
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
  const fileIds = [options.poFileId, options.quoteUploadId].filter((id): id is string => Boolean(id));
  if (fileIds.length) {
    const response = await fetch("/api/drive/file", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileIds }),
    }).catch(() => null);
    if (!response?.ok) throw new Error("rollback_drive_files_failed");
  }
  if (options.movedQuote) {
    const response = await fetch("/api/drive/supplier-quote-attachment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        operationId: options.movedQuote.operationId,
        fileId: options.movedQuote.fileId,
        restore: options.movedQuote.snapshot,
      }),
    }).catch(() => null);
    if (!response?.ok) throw new Error("rollback_moved_quote_failed");
  }
}

export async function placePurchaseFromPo(input: PlacePurchaseInput): Promise<PlacePurchaseResult> {
  const { hooks } = input;
  const signal = hooks?.signal;
  const progress = (percent: number, step: string) => hooks?.onProgress(percent, step);
  let purchaseId: string | undefined;
  let poFileId: string | undefined;
  let quoteUploadId: string | undefined;
  let movedQuote: { fileId: string; snapshot: DriveFileSnapshot; operationId: string } | undefined;

  try {
    progress(2, "เตรียมสั่งซื้อ");
    throwIfAborted(signal);

    const purchasedAt = normalizeFlexibleDate(input.purchasedAtRaw);
    if (!purchasedAt) return { ok: false, error: "ใส่วันที่เอกสารเป็น วว/ดด/ปปปป" };

    const activeLines = input.lines.filter((line) => line.id && parsePurchaseQty(line.quantity) > 0);
    if (activeLines.length === 0) return { ok: false, error: "ใส่รายการอย่างน้อย 1 แถว" };

    progress(10, "ตรวจข้อมูลบนชีต");
    if (input.queueId) {
      const sheetError = await ensureQuoteOnSheet(input.spreadsheetId, input.queueId, input.sourceDocId, signal);
      if (sheetError) return { ok: false, error: sheetError };
    }

    progress(18, "สร้างโฟลเดอร์ใน Drive");
    throwIfAborted(signal);
    let folder: { id: string; url: string; name: string };
    const pickedFolder = input.poFolder?.id?.trim();
    if (pickedFolder) {
      folder = {
        id: pickedFolder,
        url:
          input.poFolder?.url?.trim() ||
          `https://drive.google.com/drive/folders/${pickedFolder}`,
        name: "",
      };
    } else {
      try {
        folder = await ensureIssuedKindFolder(input.accountId ?? "", "po", signal);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") throw error;
        return { ok: false, error: error instanceof Error ? error.message : "สร้างโฟลเดอร์ไม่สำเร็จ" };
      }
    }
    const kindFolderUrl = folder.url;
    const folderName = folder.name;

    progress(38, "อัปโหลด PDF ใบสั่งซื้อ");
    throwIfAborted(signal);
    const poUpload = await uploadBytesToFolder(
      input.pdfBytes,
      issuedDocDrivePdfFileName(input.poNumber, input.sellerName),
      folder.id,
      signal,
    );
    if (!poUpload.ok) {
      return { ok: false, error: "อัปโหลดไฟล์ใบสั่งซื้อไม่สำเร็จ จึงยังไม่ได้บันทึกการซื้อ" };
    }
    poFileId = poUpload.id;

    progress(55, "ย้ายไฟล์ใบเสนอราคา");
    throwIfAborted(signal);
    let supplierQuoteFolderId = "";
    try {
      supplierQuoteFolderId = (await ensureSupplierQuoteFolder(input.accountId ?? "", signal)).id;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      await rollbackPlacedPurchase({ spreadsheetId: input.spreadsheetId, poFileId });
      return { ok: false, error: error instanceof Error ? error.message : "สร้างโฟลเดอร์ใบเสนอราคาไม่สำเร็จ" };
    }
    if (input.quoteDriveFileId) {
      const operationId = crypto.randomUUID();
      const moveResponse = await fetch("/api/drive/supplier-quote-attachment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          operationId,
          fileId: input.quoteDriveFileId,
          poNumber: input.poNumber,
          quoteNumber: input.quoteNumber || undefined,
          folderId: supplierQuoteFolderId,
        }),
        signal,
      });
      const moveData = (await moveResponse.json().catch(() => ({}))) as { error?: string; snapshot?: DriveFileSnapshot };
      if (!moveResponse.ok) {
        await rollbackPlacedPurchase({ spreadsheetId: input.spreadsheetId, poFileId });
        return { ok: false, error: moveData.error ?? "ย้ายไฟล์ใบเสนอราคาไม่สำเร็จ" };
      }
      if (!moveData.snapshot) throw new Error("missing_quote_move_snapshot");
      movedQuote = { fileId: input.quoteDriveFileId, snapshot: moveData.snapshot, operationId };
    } else if (input.queueId) {
      const queued = await getQueueItem(input.queueId);
      const file = queued?.blob ?? queued?.previewBlob;
      if (queued && file) {
        const uploaded = await uploadQuoteBlob(
          file,
          queued.fileName || "quote.pdf",
          supplierQuoteFolderId,
          input.poNumber,
          signal,
        );
        if (!uploaded) {
          await rollbackPlacedPurchase({ spreadsheetId: input.spreadsheetId, poFileId });
          return { ok: false, error: "อัปโหลดไฟล์ใบเสนอราคาไม่สำเร็จ" };
        }
        quoteUploadId = uploaded;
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
        folderUrl: kindFolderUrl,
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
      await rollbackPlacedPurchase({ spreadsheetId: input.spreadsheetId, purchaseId, poFileId, quoteUploadId, movedQuote });
      return { ok: false, error: data.error ?? "บันทึกการซื้อไม่สำเร็จ" };
    }

    if (data.purchaseId) purchaseId = data.purchaseId;

    progress(100, "บันทึกครบแล้ว");

    return {
      ok: true,
      folderUrl: kindFolderUrl,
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
        purchaseId,
        poFileId,
        quoteUploadId,
        movedQuote,
      });
      return { ok: false, error: "", cancelled: true };
    }
    throw error;
  }
}
