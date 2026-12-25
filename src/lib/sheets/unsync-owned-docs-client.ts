import { getQueueItem, listQueue, putQueueItem } from "@/lib/offline/db";
import { saveTrashFromDelete } from "@/lib/offline/sheet-trash";
import { invalidateSpreadsheetClientCache } from "@/lib/sheets/client-fetch-cache";
import type { SheetDeleteSnapshot } from "@/lib/sheets/mutate";

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
}

/** Client-side mirror of home-import-stack `unsyncQuotesFromSheet` (sheet + Drive + queue status). */
export async function unsyncOwnedDocsClient({
  spreadsheetId,
  signedIn,
  accountId,
  docIds: inputDocIds,
  workbookOnly = false,
  onProgress,
  onStep,
  refreshQueue,
  signal,
}: {
  spreadsheetId: string | null;
  signedIn: boolean;
  accountId: string;
  docIds: string[];
  /** ลบแถวในชีตฐานข้อมูลรวมเท่านั้น — ไม่ลบไฟล์/โฟลเดอร์ Drive และไม่แก้ชีตเอกสารออกแยก */
  workbookOnly?: boolean;
  onProgress?: (percent: number) => void;
  onStep?: (step: string) => void;
  refreshQueue: () => Promise<void>;
  signal?: AbortSignal;
}): Promise<{ message: string; ok: boolean; aborted?: boolean }> {
  const trashDriveFiles = !workbookOnly;
  if (!signedIn) return { message: "เข้าสู่ระบบก่อนยกเลิกการบันทึก", ok: false };

  const docIds = [...new Set(inputDocIds.map((id) => id.trim()).filter(Boolean))];
  if (docIds.length === 0) return { message: "ใบนี้ยังไม่อยู่ในชีต", ok: false };

  try {
    throwIfAborted(signal);
    onStep?.("เตรียมยกเลิกการบันทึก");

    const queued = await listQueue(accountId);
    throwIfAborted(signal);
    const queueByDocId = new Map(
      queued.map((item) => [(item.draft.docId ?? "").trim(), item] as const),
    );
    const driveFileIds = trashDriveFiles
      ? docIds.flatMap((docId) => {
          const driveId = queueByDocId.get(docId)?.driveFileId;
          return driveId ? [driveId] : [];
        })
      : [];
    const queueIds = docIds.flatMap((docId) => {
      const item = queueByDocId.get(docId);
      return item ? [item.id] : [];
    });

    onProgress?.(12);
    onStep?.("ลบข้อมูลในชีต");
    let sheetRemoved = 0;
    let sheetUnreachable = false;
    if (spreadsheetId) {
      const response = await fetch("/api/sheets/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spreadsheetId, docIds, driveFileIds, workbookOnly }),
        signal,
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        removed?: number;
        snapshot?: SheetDeleteSnapshot | null;
        trashId?: string | null;
      };
      if (!response.ok) {
        if (response.status !== 404 && response.status !== 502) {
          return { message: data.error ?? "ยกเลิกการบันทึกไม่สำเร็จ", ok: false };
        }
        sheetUnreachable = true;
      } else {
        sheetRemoved = data.removed ?? 0;
        invalidateSpreadsheetClientCache(spreadsheetId);
        if (data.snapshot && spreadsheetId && !data.trashId) {
          await saveTrashFromDelete({
            accountId,
            spreadsheetId,
            snapshot: data.snapshot,
            driveFileIds,
          });
        }
      }
    } else {
      sheetUnreachable = true;
    }

    throwIfAborted(signal);
    const alreadyGone = sheetUnreachable || sheetRemoved === 0;
    onProgress?.(docIds.length === 1 ? 42 : 55);

    const trashed = new Set<string>();
    let driveNote = "";
    if (trashDriveFiles && driveFileIds.length > 0) {
      onStep?.("ลบไฟล์ใน Drive");
      const driveResponse = await fetch("/api/drive/file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileIds: driveFileIds }),
        signal,
      });
      const driveData = (await driveResponse.json().catch(() => ({}))) as { error?: string; trashed?: string[] };
      for (const fileId of driveData.trashed ?? []) trashed.add(fileId);
      if (!driveResponse.ok) driveNote = driveData.error ?? "ลบไฟล์ใน Drive ไม่สำเร็จ";
    }

    throwIfAborted(signal);
    onProgress?.(docIds.length === 1 ? 72 : 82);
    onStep?.("อัปเดตคิวในหน้าหลัก");

    const removedIds = new Set(docIds);
    let processed = 0;
    for (const id of queueIds) {
      throwIfAborted(signal);
      const item = await getQueueItem(id);
      if (!item || !removedIds.has(item.draft.docId)) continue;
      const fileGone = trashDriveFiles && (!item.driveFileId || trashed.has(item.driveFileId));
      await putQueueItem({
        ...item,
        status: "queued",
        driveFileId: fileGone ? undefined : item.driveFileId,
        driveUrl: fileGone ? undefined : item.driveUrl,
        error: undefined,
        updatedAt: new Date().toISOString(),
      });
      processed += 1;
      onProgress?.(Math.min(100, Math.round((processed / docIds.length) * 100)));
    }

    await refreshQueue();
    throwIfAborted(signal);
    onProgress?.(100);
    onStep?.("ยกเลิกการบันทึกแล้ว");

    const count = sheetRemoved;
    const message = workbookOnly
      ? sheetUnreachable
        ? "เข้าชีตไม่ได้ — เคลียร์สถานะในหน้านี้แล้ว"
        : alreadyGone
          ? "ไม่มีแถวในชีตแล้ว เคลียร์สถานะในหน้านี้"
          : `ลบออกจากชีตฐานข้อมูลรวมแล้ว ${count} ใบ`
      : sheetUnreachable
        ? driveNote
          ? `เข้าชีตไม่ได้ — เคลียร์สถานะในหน้านี้แล้ว (${driveNote})`
          : "เข้าชีตไม่ได้ — เคลียร์สถานะในหน้านี้แล้ว"
        : alreadyGone
          ? driveNote
            ? `ไม่มีแถวในชีตแล้ว เคลียร์สถานะในหน้านี้ — ${driveNote}`
            : driveFileIds.length > 0
              ? "ไม่มีแถวในชีตแล้ว เคลียร์สถานะและนำไฟล์ออกจาก Drive"
              : "ไม่มีแถวในชีตแล้ว เคลียร์สถานะในหน้านี้"
          : driveNote
            ? `นำข้อมูลออกจากชีตแล้ว ${count} ใบ — ${driveNote}`
            : driveFileIds.length > 0
              ? `นำข้อมูลออกจากชีตและ Drive แล้ว ${count} ใบ`
              : `นำข้อมูลออกจากชีตแล้ว ${count} ใบ`;

    return { message, ok: true };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return { message: "ยกเลิกแล้ว", ok: false, aborted: true };
    }
    throw error;
  }
}