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
}): Promise<{ ok: boolean; message: string; warning?: string }> {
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
    ok?: boolean;
    restored?: boolean;
    driveMissed?: number;
  };
  const sheetRestored = (response.ok && data?.ok === true) || data?.restored === true;
  if (!sheetRestored) {
    return {
      ok: false,
      message: data?.error ?? "กู้คืนไม่สำเร็จ",
    };
  }

  invalidateSpreadsheetClientCache(record.spreadsheetId);
  const warnings: string[] = [];
  if (data.driveMissed) warnings.push(`กู้คืนไฟล์หรือโฟลเดอร์ใน Drive ไม่ครบ ${data.driveMissed} รายการ`);
  if (data.error) warnings.push(data.error);
  let updated = 0;
  let unmatched = 0;
  try {
    await rememberIssuedDocsFromSnapshot(record.snapshot, record.driveFileIds);
    onProgress?.(55);
    onStep?.("คืนสถานะคิวหน้าหลัก");
    const queued = await listQueue(record.accountId);
    const docIds = new Set(record.docIds);
    const onlyFile = docIds.size === 1 && record.driveFileIds.length === 1 ? record.driveFileIds[0] : undefined;
    for (const item of queued) {
      const id = item.draft.docId.trim();
      if (!docIds.has(id)) continue;
      const mapped = record.snapshot.driveByDocId?.[id];
      const file = mapped && record.driveFileIds.includes(mapped) ? mapped : onlyFile;
      if (!item.driveFileId && !file && record.driveFileIds.length && !record.snapshot.driveByDocId) unmatched++;
      await putQueueItem({
        ...item,
        status: "synced",
        driveFileId: item.driveFileId || file,
        error: undefined,
        updatedAt: new Date().toISOString(),
      });
      updated++;
    }
    onProgress?.(85);
    await refreshQueue();
  } catch {
    warnings.push("ข้อมูลในเครื่องอาจไม่ครบ กรุณาโหลดหน้าใหม่");
  }
  if (unmatched) warnings.push(`ระบุไฟล์ Drive ของเอกสารไม่ได้ ${unmatched} ใบ`);
  try {
    await deleteSheetTrash(record.id);
  } catch {
    warnings.push("ลบรายการจากถังขยะในเครื่องไม่สำเร็จ");
  }
  onProgress?.(100);
  onStep?.("กู้คืนแล้ว");

  const kind = sheetTrashRecordKindLabel(record);
  const warning = warnings.join(" · ");
  return {
    ok: true,
    warning: warning || undefined,
    message: [`กู้คืน${kind}ลงชีตแล้ว`, updated ? "อัปเดตคิวหน้าหลักแล้ว" : "", warning].filter(Boolean).join(" · "),
  };
}