import type { DraftDocument, QueueStatus } from "@/types/procurement";

const DB_NAME = "lnwcost";
const STORE = "queue";

export interface QueueRecord {
  id: string;
  accountId: string;
  hash: string;
  status: QueueStatus;
  fileName: string;
  mimeType: string;
  blob?: Blob;
  /** เก็บสำหรับ thumbnail — ไม่ลบตอนบันทึกชีต */
  previewBlob?: Blob;
  driveFileId?: string;
  driveUrl?: string;
  draft: DraftDocument;
  error?: string;
  updatedAt: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("accountId", "accountId", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function listQueue(accountId: string): Promise<QueueRecord[]> {
  const db = await openDb();
  const items = await requestToPromise(db.transaction(STORE).objectStore(STORE).index("accountId").getAll(accountId));
  db.close();
  return items;
}

export async function getQueueItem(id: string): Promise<QueueRecord | null> {
  const db = await openDb();
  const item = await requestToPromise(db.transaction(STORE).objectStore(STORE).get(id));
  db.close();
  return item ?? null;
}

export async function putQueueItem(record: QueueRecord): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).put(record);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function deleteQueueItem(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).delete(id);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export function queueId(accountId: string, hash: string): string {
  return `${accountId}:${hash}`;
}

export function queuePreviewBlob(item: QueueRecord): Blob | undefined {
  return item.blob ?? item.previewBlob;
}
