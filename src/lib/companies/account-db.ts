import { COMPANY_STORE, ISSUED_PO_STORE, ISSUED_QUOTE_STORE, ISSUED_FORMAT_PREVIEW_STORE } from "@/lib/offline/db";

let activeAccount = "";
const connections = new Map<string, Promise<IDBDatabase>>();

export function setActiveCompanyAccount(accountId: string): void {
  activeAccount = accountId.trim();
}

export function activeCompanyAccount(): string {
  return activeAccount;
}

export function requireCompanyAccount(): string {
  if (!activeAccount) throw new Error("company_account_required");
  return activeAccount;
}

export function openCompanyDb(accountId = requireCompanyAccount()): Promise<IDBDatabase> {
  if (!accountId.trim()) return Promise.reject(new Error("company_account_required"));
  const pending = connections.get(accountId);
  if (pending) return pending;
  const connection = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(`lnwcost-companies:${encodeURIComponent(accountId)}`, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore(COMPANY_STORE, { keyPath: "id" });
      db.createObjectStore(ISSUED_FORMAT_PREVIEW_STORE, { keyPath: "id" });
      for (const name of [ISSUED_PO_STORE, ISSUED_QUOTE_STORE]) {
        const store = db.createObjectStore(name, { keyPath: "id" });
        store.createIndex("companyId", "companyId", { unique: false });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onclose = () => {
        if (connections.get(accountId) === connection) connections.delete(accountId);
      };
      db.onversionchange = () => {
        db.close();
        if (connections.get(accountId) === connection) connections.delete(accountId);
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    connections.delete(accountId);
    throw error;
  });
  connections.set(accountId, connection);
  return connection;
}

export async function wipeCompanyDb(accountId: string): Promise<void> {
  if (!accountId) return;
  const connection = connections.get(accountId);
  if (connection) (await connection).close();
  connections.delete(accountId);
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(`lnwcost-companies:${encodeURIComponent(accountId)}`);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("company_database_blocked"));
  });
}
