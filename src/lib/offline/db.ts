import type { DraftDocument, QueueStatus } from "@/types/procurement";

const DB_NAME = "lnwcost";
const STORE = "queue";
const DB_VERSION = 5;

export const COMPANY_STORE = "companies";
export const ISSUED_PO_STORE = "issued_pos";
export const ISSUED_QUOTE_STORE = "issued_quotes";
export const TRASH_STORE = "sheet_trash";
export const ISSUED_FORMAT_PREVIEW_STORE = "issued_format_previews";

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

let sharedAppDb: IDBDatabase | null = null;
let openAppDbInflight: Promise<IDBDatabase> | null = null;

function dbConnectionUsable(db: IDBDatabase): boolean {
  try {
    db.transaction(STORE, "readonly");
    return true;
  } catch {
    return false;
  }
}

export function openAppDb(): Promise<IDBDatabase> {
  if (sharedAppDb && dbConnectionUsable(sharedAppDb)) return Promise.resolve(sharedAppDb);
  if (sharedAppDb) sharedAppDb = null;
  if (openAppDbInflight) return openAppDbInflight;
  openAppDbInflight = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("accountId", "accountId", { unique: false });
      }
      if (!db.objectStoreNames.contains(COMPANY_STORE)) {
        db.createObjectStore(COMPANY_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(ISSUED_PO_STORE)) {
        const issued = db.createObjectStore(ISSUED_PO_STORE, { keyPath: "id" });
        issued.createIndex("companyId", "companyId", { unique: false });
      }
      if (!db.objectStoreNames.contains(ISSUED_QUOTE_STORE)) {
        const issued = db.createObjectStore(ISSUED_QUOTE_STORE, { keyPath: "id" });
        issued.createIndex("companyId", "companyId", { unique: false });
      }
      if (!db.objectStoreNames.contains(TRASH_STORE)) {
        const trash = db.createObjectStore(TRASH_STORE, { keyPath: "id" });
        trash.createIndex("accountId", "accountId", { unique: false });
      }
      if (!db.objectStoreNames.contains(ISSUED_FORMAT_PREVIEW_STORE)) {
        db.createObjectStore(ISSUED_FORMAT_PREVIEW_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      sharedAppDb = db;
      db.onclose = () => {
        if (sharedAppDb === db) sharedAppDb = null;
      };
      db.onversionchange = () => {
        db.close();
      };
      openAppDbInflight = null;
      resolve(db);
    };
    request.onerror = () => {
      openAppDbInflight = null;
      reject(request.error);
    };
  });
  return openAppDbInflight;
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

export async function listQueue(accountId: string): Promise<QueueRecord[]> {
  const db = await openDb();
  return requestToPromise(db.transaction(STORE).objectStore(STORE).index("accountId").getAll(accountId));
}

export async function getQueueItem(id: string): Promise<QueueRecord | null> {
  const found = await getQueueItems([id]);
  return found.get(id) ?? null;
}

/** One read transaction for a stack — avoids opening IndexedDB once per document. */
export async function getQueueItems(ids: string[]): Promise<Map<string, QueueRecord>> {
  const unique = [...new Set(ids)];
  const map = new Map<string, QueueRecord>();
  if (unique.length === 0) return map;
  const db = await openDb();
  const store = db.transaction(STORE).objectStore(STORE);
  const rows = await Promise.all(
    unique.map((id) => requestToPromise<QueueRecord | undefined>(store.get(id))),
  );
  unique.forEach((id, index) => {
    const row = rows[index];
    if (row) map.set(id, row);
  });
  return map;
}

export async function putQueueItem(record: QueueRecord): Promise<void> {
  await putQueueItems([record]);
}

/** One write transaction for a sync chunk. */
export async function putQueueItems(records: QueueRecord[]): Promise<void> {
  if (records.length === 0) return;
  const db = await openDb();
  const tx = db.transaction(STORE, "readwrite");
  const store = tx.objectStore(STORE);
  for (const record of records) store.put(record);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteQueueItem(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).delete(id);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function queueId(accountId: string, hash: string): string {
  return `${accountId}:${hash}`;
}

export function queuePreviewBlob(item: QueueRecord): Blob | undefined {
  return item.blob ?? item.previewBlob;
}

const ALL_STORES = [
  STORE,
  COMPANY_STORE,
  ISSUED_PO_STORE,
  ISSUED_QUOTE_STORE,
  TRASH_STORE,
  ISSUED_FORMAT_PREVIEW_STORE,
] as const;

async function clearAllAppDbStores(db: IDBDatabase): Promise<void> {
  const tx = db.transaction(ALL_STORES, "readwrite");
  for (const name of ALL_STORES) tx.objectStore(name).clear();
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** ล้างข้อมูลแอปใน IndexedDB บนเครื่องนี้ — ใช้ตอนออกจากระบบหลังยืนยัน */
export async function wipeAppIndexedDb(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  if (openAppDbInflight) {
    try {
      await openAppDbInflight;
    } catch {
      /* opening failed — still try delete/clear */
    }
  }
  if (sharedAppDb) {
    sharedAppDb.close();
    sharedAppDb = null;
  }
  openAppDbInflight = null;
  const deleted = await new Promise<boolean>((resolve) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve(true);
    request.onerror = () => resolve(false);
    request.onblocked = () => resolve(false);
  });
  if (deleted) return;
  const db = await openAppDb();
  await clearAllAppDbStores(db);
  db.close();
  sharedAppDb = null;
  openAppDbInflight = null;
}
