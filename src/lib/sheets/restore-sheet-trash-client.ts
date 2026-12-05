import { listQueue, putQueueItem } from "@/lib/offline/db";
import {
  deleteSheetTrash,
  isServerTrashId,
  sheetTrashRecordKindLabel,
  type SheetTrashRecord,
} from "@/lib/offline/sheet-trash";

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
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) {
    return { ok: false, message: data.error ?? "กู้คืนไม่สำเร็จ" };
  }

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
  await deleteSheetTrash(record.id);
  onProgress?.(100);
  onStep?.("กู้คืนแล้ว");

  const kind = sheetTrashRecordKindLabel(record);
  return {
    ok: true,
    message:
      updated > 0 ? `กู้คืน${kind}แล้ว — คิวหน้าหลักอัปเดตแล้ว` : `กู้คืน${kind}แล้ว`,
  };
}