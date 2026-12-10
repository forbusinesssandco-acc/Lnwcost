import { TAB_NAMES } from "@/constants/sheets";
import type { SheetTrashRecord } from "@/lib/db/sheet-trash";
import { TRASH_STORE, openAppDb } from "@/lib/offline/db";
import {
  allIssuedSyncTabTitles,
  allRetiredBlankDocTabTitles,
} from "@/lib/sheets/issued-doc-tabs";
import type { SheetDeleteSnapshot } from "@/lib/sheets/mutate";

export type { SheetTrashRecord } from "@/lib/db/sheet-trash";
export { SHEET_TRASH_RETENTION_DAYS } from "@/lib/db/sheet-trash";

export const SHEET_TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isServerTrashId(id: string): boolean {
  return UUID_RE.test(id);
}

function openDb(): Promise<IDBDatabase> {
  return openAppDb();
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function supplierLabelFromSnapshot(snapshot: SheetDeleteSnapshot): { supplierName: string; supplierId: string } {
  const quote = snapshot.tabs[TAB_NAMES.quotes]?.[0];
  return {
    supplierName: (quote?.supplier_name ?? "").trim(),
    supplierId: (quote?.supplier_id ?? "").trim(),
  };
}

const ISSUED_TRASH_TAB_TITLES = new Set([
  ...allIssuedSyncTabTitles(),
  ...allRetiredBlankDocTabTitles(),
]);

/** ยกเลิกบันทึกชีตจากหน้าหลัก = ฐานข้อมูลรวม; เอกสาร = แถบเอกสารที่ออกเอง (PO/PQT ฯลฯ) ใน snapshot */
export function sheetTrashRecordKindLabel(record: Pick<SheetTrashRecord, "snapshot">): "เอกสาร" | "ฐานข้อมูลรวม" {
  const tabs = record.snapshot?.tabs ?? {};
  for (const title of ISSUED_TRASH_TAB_TITLES) {
    if ((tabs[title]?.length ?? 0) > 0) return "เอกสาร";
  }
  return "ฐานข้อมูลรวม";
}

export async function putSheetTrash(record: SheetTrashRecord): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(TRASH_STORE, "readwrite");
  tx.objectStore(TRASH_STORE).put(record);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function deleteSheetTrash(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(TRASH_STORE, "readwrite");
  tx.objectStore(TRASH_STORE).delete(id);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listSheetTrashLocal(accountId: string): Promise<SheetTrashRecord[]> {
  const db = await openDb();
  const all = (await requestToPromise(
    db.transaction(TRASH_STORE).objectStore(TRASH_STORE).index("accountId").getAll(accountId),
  )) as SheetTrashRecord[];
  db.close();
  const cutoff = Date.now() - SHEET_TRASH_RETENTION_MS;
  const kept: SheetTrashRecord[] = [];
  for (const row of all) {
    if (Date.parse(row.deletedAt) < cutoff) {
      await deleteSheetTrash(row.id);
      continue;
    }
    kept.push(row);
  }
  kept.sort((a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt));
  return kept;
}

export async function listSheetTrashForAccount(accountId: string): Promise<{
  items: SheetTrashRecord[];
  server: boolean;
}> {
  const response = await fetch("/api/sheets/trash");
  const data = (await response.json().catch(() => ({}))) as {
    server?: boolean;
    items?: SheetTrashRecord[];
    error?: string;
  };
  if (response.ok && data.server && Array.isArray(data.items)) {
    return { items: data.items, server: true };
  }
  return { items: await listSheetTrashLocal(accountId), server: false };
}

export async function purgeSheetTrashRecord(record: SheetTrashRecord): Promise<void> {
  if (isServerTrashId(record.id)) {
    await fetch(`/api/sheets/trash?id=${encodeURIComponent(record.id)}`, { method: "DELETE" });
  }
  await deleteSheetTrash(record.id).catch(() => undefined);
}

export function newSheetTrashId(accountId: string, docIds: string[]): string {
  return `${accountId}:${docIds.slice().sort().join(",")}:${Date.now()}`;
}

export async function saveTrashFromDelete({
  accountId,
  spreadsheetId,
  snapshot,
  driveFileIds,
}: {
  accountId: string;
  spreadsheetId: string;
  snapshot: SheetDeleteSnapshot;
  driveFileIds: string[];
}): Promise<void> {
  const { supplierName, supplierId } = supplierLabelFromSnapshot(snapshot);
  await putSheetTrash({
    id: newSheetTrashId(accountId, snapshot.docIds),
    accountId,
    spreadsheetId,
    supplierName,
    supplierId,
    docIds: snapshot.docIds,
    deletedAt: new Date().toISOString(),
    snapshot,
    driveFileIds,
  });
}