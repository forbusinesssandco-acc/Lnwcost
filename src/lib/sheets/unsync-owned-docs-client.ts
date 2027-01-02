import { getQueueItem, listQueue, putQueueItem } from "@/lib/offline/db";
import { saveTrashFromDelete } from "@/lib/offline/sheet-trash";
import { invalidateSpreadsheetClientCache } from "@/lib/sheets/client-fetch-cache";
import type { SheetDeleteSnapshot } from "@/lib/sheets/mutate";

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
}

/** Only a confirmed sheet removal authorizes moving its files and resetting its queue rows. */
export async function unsyncOwnedDocsClient({
  spreadsheetId,
  signedIn,
  accountId,
  docIds: inputDocIds,
  selectedFiles,
  onRemoved,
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
  selectedFiles?: Map<string, string>;
  onRemoved?: (ids: string[]) => void;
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

  if (!spreadsheetId) return { ok: false, message: "กรุณาเชื่อมชีตก่อนยกเลิกการบันทึก" };
  let confirmed = false;
  try {
    throwIfAborted(signal);
    onStep?.("เตรียมยกเลิกการบันทึก");

    const queued = await listQueue(accountId);
    throwIfAborted(signal);
    const selected = queued.filter((item) => docIds.includes(item.draft.docId.trim()));
    const driveByDocId = new Map(selectedFiles);
    for (const item of selected) {
      if (item.driveFileId) driveByDocId.set(item.draft.docId.trim(), item.driveFileId);
    }
    if (!trashDriveFiles) driveByDocId.clear();
    for (const [docId, fileId] of driveByDocId) {
      if (queued.some((item) => item.driveFileId === fileId && !docIds.includes(item.draft.docId.trim()))) {
        driveByDocId.delete(docId);
      }
    }
    onProgress?.(12);
    onStep?.("ลบข้อมูลในชีต");
    const response = await fetch("/api/sheets/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        spreadsheetId, docIds, workbookOnly,
        driveFileIds: [...driveByDocId.values()], driveByDocId: Object.fromEntries(driveByDocId),
      }),
      signal,
    });
    const data = (await response.json()) as {
      error?: string; removed?: number; snapshot?: SheetDeleteSnapshot | null; trashId?: string | null;
    };
    if (!response.ok || !data.removed || !data.snapshot?.docIds?.length) {
      return { ok: false, message: data.error || "ยืนยันการลบจากชีตไม่ได้ กรุณาตรวจสอบชีตก่อนลองอีกครั้ง" };
    }
    const snapshot = data.snapshot;
    const removedIds = new Set(snapshot.docIds.filter((id) => docIds.includes(id)));
    if (removedIds.size !== data.removed) {
      return { ok: false, message: "จำนวนเอกสารที่ลบไม่ตรงกัน กรุณาตรวจสอบชีตและ Drive" };
    }
    confirmed = true;
    invalidateSpreadsheetClientCache(spreadsheetId);
    const driveFileIds = [...new Set([...removedIds].flatMap((id) => {
      const file = driveByDocId.get(id);
      if (!file || snapshot.driveByDocId?.[id] !== file) return [];
      return [...driveByDocId].some(([other, value]) => value === file && !removedIds.has(other)) ? [] : [file];
    }))];
    if (!data.trashId) await saveTrashFromDelete({ accountId, spreadsheetId, snapshot, driveFileIds });
    throwIfAborted(signal);
    onProgress?.(docIds.length === 1 ? 42 : 55);

    const trashed = new Set<string>();
    let driveNote = "";
    if (trashDriveFiles && driveFileIds.length > 0) {
      onStep?.("ลบไฟล์ใน Drive");
      try {
        const driveResponse = await fetch("/api/drive/file", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fileIds: driveFileIds }),
          signal,
        });
        const receipt = await driveResponse.json();
        for (const id of driveFileIds) if (Array.isArray(receipt.trashed) && receipt.trashed.includes(id)) trashed.add(id);
        if (!driveResponse.ok || trashed.size !== driveFileIds.length) driveNote = "ย้ายไฟล์ใน Drive ไม่ครบ";
      } catch {
        driveNote = "ยืนยันการย้ายไฟล์ใน Drive ไม่ได้";
      }
    }

    throwIfAborted(signal);
    onProgress?.(docIds.length === 1 ? 72 : 82);
    onStep?.("อัปเดตคิวในหน้าหลัก");

    let processed = 0;
    for (const { id } of selected) {
      throwIfAborted(signal);
      const item = await getQueueItem(id);
      if (!item || item.accountId !== accountId || !removedIds.has(item.draft.docId.trim())) continue;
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

    onRemoved?.([...removedIds]);
    await refreshQueue();
    throwIfAborted(signal);
    onProgress?.(100);
    onStep?.("ยกเลิกการบันทึกแล้ว");

    const scope = workbookOnly ? "ชีตฐานข้อมูลรวม" : trashed.size > 0 ? "ชีตและ Drive" : "ชีต";
    const count = removedIds.size === docIds.length ? String(removedIds.size) : `${removedIds.size} จาก ${docIds.length}`;
    const message = [`นำข้อมูลออกจาก${scope}แล้ว ${count} ใบ`, driveNote].filter(Boolean).join(" — ");
    return { message, ok: true };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return { message: "ยกเลิกแล้ว", ok: false, aborted: true };
    }
    return { ok: false, message: confirmed
      ? "ลบข้อมูลในชีตแล้ว แต่ปรับสถานะในเครื่องไม่สำเร็จ กรุณาตรวจสอบชีตและ Drive"
      : "ยืนยันการลบจากชีตไม่ได้ กรุณาตรวจสอบชีตก่อนลองอีกครั้ง" };
  }
}