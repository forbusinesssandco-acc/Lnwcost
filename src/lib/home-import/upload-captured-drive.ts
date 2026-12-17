import { ensureSupplierQuoteFolder } from "@/lib/drive/supplier-quote-folder";
import { getQueueItem, putQueueItem, type QueueRecord } from "@/lib/offline/db";

const MAX_DRIVE_BYTES = 4 * 1024 * 1024;

export type UploadCapturedDriveResult = {
  ok: number;
  failed: number;
  skipped: number;
  lastError: string;
};

async function uploadQueueBlob(
  item: QueueRecord,
  folderId: string,
): Promise<{ ok: boolean; id?: string; url?: string; error?: string }> {
  const blob = item.blob ?? item.previewBlob;
  if (!blob || blob.size === 0) {
    return { ok: false, error: "ไม่มีไฟล์ต้นฉบับ" };
  }
  if (blob.size > MAX_DRIVE_BYTES) {
    return { ok: false, error: "ไฟล์ใหญ่เกิน 4 MB" };
  }
  const body = new FormData();
  body.set("file", blob, item.fileName || "upload");
  body.set("folderId", folderId);
  const response = await fetch("/api/drive/upload", { method: "POST", body });
  const data = (await response.json().catch(() => ({}))) as {
    id?: string;
    url?: string;
    error?: string;
  };
  if (!response.ok || !data.id) {
    return { ok: false, error: data.error ?? "อัปโหลด Drive ไม่สำเร็จ" };
  }
  return {
    ok: true,
    id: data.id,
    url: data.url ?? `https://drive.google.com/file/d/${data.id}/view`,
  };
}

/** อัปโหลดไฟล์ต้นฉบับจากคิวไปโฟลเดอร์ใบเสนอราคาซัพพลายเออร์ */
export async function uploadCapturedQueueToDrive(options: {
  accountId: string;
  queueIds: string[];
}): Promise<UploadCapturedDriveResult> {
  let ok = 0;
  let failed = 0;
  let skipped = 0;
  let lastError = "";

  let folderId: string;
  try {
    folderId = (await ensureSupplierQuoteFolder(options.accountId)).id;
  } catch {
    return { ok: 0, failed: options.queueIds.length, skipped: 0, lastError: "สร้างโฟลเดอร์ Drive ไม่สำเร็จ" };
  }

  for (const id of options.queueIds) {
    const item = await getQueueItem(id);
    if (!item) {
      skipped += 1;
      continue;
    }
    if (item.driveFileId?.trim()) {
      skipped += 1;
      continue;
    }
    const uploaded = await uploadQueueBlob(item, folderId);
    if (uploaded.ok && uploaded.id) {
      await putQueueItem({
        ...item,
        driveFileId: uploaded.id,
        driveUrl: uploaded.url,
        updatedAt: new Date().toISOString(),
      });
      ok += 1;
    } else {
      failed += 1;
      if (uploaded.error) lastError = uploaded.error;
    }
  }

  return { ok, failed, skipped, lastError };
}