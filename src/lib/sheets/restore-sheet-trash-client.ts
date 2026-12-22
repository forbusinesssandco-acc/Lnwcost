import { rememberIssuedDocsFromSnapshot } from "@/lib/companies/store";
import { listQueue, putQueueItem } from "@/lib/offline/db";
import {
  deleteSheetTrash,
  isServerTrashId,
  sheetTrashRecordKindLabel,
  type SheetTrashRecord,
} from "@/lib/offline/sheet-trash";
import { invalidateSpreadsheetClientCache } from "@/lib/sheets/client-fetch-cache";

export async function restoreSheetTrashRecord({
  record,
  refreshQueue,
  onProgress,
  onStep,
  signal,
}: {
  record: SheetTrashRecord;
  refreshQueue: () => Promise<void>;
  onProgress?: (percent: number) => void;
  onStep?: (step: string) => void;
  signal?: AbortSignal;
}): Promise<{ ok: boolean; message: string }> {
  onStep?.("เขียนข้อมูลกลับชีต");
  onProgress?.(15);
  const response = await fetch("/api/sheets/restore", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      spreadsheetId: record.spreadsheetId,
      snapshot: record.snapshot,
      driveFileIds: record.driveFileIds,
      trashId: isServerTrashId(record.id) ? record.id : undefined,
    }),
    signal,
  });
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    restored?: boolean;
    driveMissed?: number;
  };
  const sheetRestored = response.ok || data.restored === true;
  if (!sheetRestored) {
    return {
      ok: false,
      message: data.error ?? "กู้คืนไม่สำเร็จ",
    };
  }

  invalidateSpreadsheetClientCache(record.spreadsheetId);
  await rememberIssuedDocsFromSnapshot(record.snapshot, record.driveFileIds);

  onProgress?.(55);
  onStep?.("คืนสถานะคิวหน้าหลัก");

  const queued = await listQueue(record.accountId);
  const docIds = new Set(record.docIds);
  let updated = 0;
  for (const item of queued) {
    if (!docIds.has((item.draft.docId ?? "").trim())) continue;
    const driveId = item.driveFileId ?? record.driveFileIds[0];
    await putQueueItem({
      ...item,
      status: "synced",
      driveFileId: driveId ?? item.driveFileId,
      error: undefined,
      updatedAt: new Date().toISOString(),
    });
    updated += 1;
  }

  onProgress?.(85);
  await refreshQueue();
  try {
    await deleteSheetTrash(record.id);
  } catch {
    // ชีตกู้คืนแล้ว — รายการอาจยังโผล่ในรายการเครื่องจนกว่าจะลบถาวร
  }
  onProgress?.(100);
  onStep?.("กู้คืนแล้ว");

  const kind = sheetTrashRecordKindLabel(record);
  const driveNote =
    typeof data.driveMissed === "number" && data.driveMissed > 0
      ? ` — คืนไฟล์ Drive ไม่ครบ ${data.driveMissed} รายการ`
      : "";
  const queueNote = updated > 0 ? " — คิวหน้าหลักอัปเดตแล้ว" : "";
  const trashNote = !response.ok && data.error ? ` — ${data.error}` : "";
  return {
    ok: true,
    message: `กู้คืน${kind}แล้ว${queueNote}${driveNote}${trashNote}`,
  };
}