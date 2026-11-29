import { SEED_COMPANY, SEED_LOGO_PATH } from "@/lib/companies/seed";
import { COMPANY_STORE, ISSUED_PO_STORE, ISSUED_QUOTE_STORE, openAppDb } from "@/lib/offline/db";

export type CompanyRecord = {
  id: string;
  legalName: string;
  branch: string;
  address: string;
  phone: string;
  taxId: string;
  email: string;
  paymentTerms: string;
  buyerName: string;
  logo?: Blob;
  /** ลายเซ็นผู้สั่งซื้อบนใบ PO */
  signature?: Blob;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};

export type IssuedPoRecord = {
  id: string;
  companyId: string;
  number: string;
  docDate: string;
  supplierName: string;
  driveUrl?: string;
  driveFileId?: string;
  createdAt: string;
};

export type IssuedQuoteRecord = {
  id: string;
  companyId: string;
  number: string;
  docDate: string;
  customerName: string;
  driveUrl?: string;
  driveFileId?: string;
  createdAt: string;
};

const SEED_FLAG = "lnwcost:companies-seeded";

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function byName(left: CompanyRecord, right: CompanyRecord): number {
  if (left.isDefault !== right.isDefault) return left.isDefault ? -1 : 1;
  return left.legalName.localeCompare(right.legalName, "th");
}

export async function listCompanies(): Promise<CompanyRecord[]> {
  const db = await openAppDb();
  const rows = await requestToPromise(db.transaction(COMPANY_STORE).objectStore(COMPANY_STORE).getAll());
  db.close();
  return (rows as CompanyRecord[]).sort(byName);
}

export async function saveCompany(record: CompanyRecord): Promise<void> {
  const db = await openAppDb();
  const tx = db.transaction(COMPANY_STORE, "readwrite");
  const store = tx.objectStore(COMPANY_STORE);
  if (record.isDefault) {
    const all = (await requestToPromise(store.getAll())) as CompanyRecord[];
    for (const row of all) {
      if (row.id !== record.id && row.isDefault) store.put({ ...row, isDefault: false });
    }
  }
  store.put(record);
  await txDone(tx);
  db.close();
}

export async function deleteCompany(id: string): Promise<void> {
  const db = await openAppDb();
  const tx = db.transaction(COMPANY_STORE, "readwrite");
  const store = tx.objectStore(COMPANY_STORE);
  const all = (await requestToPromise(store.getAll())) as CompanyRecord[];
  const target = all.find((row) => row.id === id);
  store.delete(id);
  if (target?.isDefault) {
    const next = all.find((row) => row.id !== id);
    if (next) store.put({ ...next, isDefault: true });
  }
  await txDone(tx);
  db.close();
}

let boot: Promise<void> | null = null;

async function collapseIdenticalCompanies(): Promise<void> {
  const rows = await listCompanies();
  const groups = new Map<string, CompanyRecord[]>();
  for (const row of rows) {
    const key = `${row.legalName}\n${row.taxId}\n${row.phone}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const keep = group.find((row) => row.isDefault) ?? group[0];
    if (!keep) continue;
    for (const row of group) {
      if (row.id !== keep.id) await deleteCompany(row.id);
    }
  }
}

async function seedCompanies(): Promise<void> {
  await collapseIdenticalCompanies();
  const existing = await listCompanies();
  if (existing.length > 0) {
    localStorage.setItem(SEED_FLAG, "1");
    return;
  }
  let logo: Blob | undefined;
  try {
    const response = await fetch(SEED_LOGO_PATH);
    if (response.ok) logo = await response.blob();
  } catch {
    logo = undefined;
  }
  const now = new Date().toISOString();
  const record: CompanyRecord = {
    id: crypto.randomUUID(),
    ...SEED_COMPANY,
    logo,
    isDefault: true,
    createdAt: now,
    updatedAt: now,
  };
  await saveCompany(record);
  localStorage.setItem(SEED_FLAG, "1");
}

export function ensureCompanies(): Promise<CompanyRecord[]> {
  boot ??= seedCompanies();
  return boot.then(() => listCompanies());
}

export function emptyCompany(): CompanyRecord {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    legalName: "",
    branch: "สำนักงานใหญ่",
    address: "",
    phone: "",
    taxId: "",
    email: "",
    paymentTerms: "",
    buyerName: "",
    isDefault: false,
    createdAt: now,
    updatedAt: now,
  };
}

export async function listIssuedPos(companyId: string): Promise<IssuedPoRecord[]> {
  const db = await openAppDb();
  const rows = await requestToPromise(
    db.transaction(ISSUED_PO_STORE).objectStore(ISSUED_PO_STORE).index("companyId").getAll(companyId),
  );
  db.close();
  return rows as IssuedPoRecord[];
}

export async function rememberIssuedPo(record: IssuedPoRecord): Promise<void> {
  const db = await openAppDb();
  const tx = db.transaction(ISSUED_PO_STORE, "readwrite");
  tx.objectStore(ISSUED_PO_STORE).put(record);
  await txDone(tx);
  db.close();
}

export async function forgetIssuedPo(id: string): Promise<void> {
  const db = await openAppDb();
  const tx = db.transaction(ISSUED_PO_STORE, "readwrite");
  tx.objectStore(ISSUED_PO_STORE).delete(id);
  await txDone(tx);
  db.close();
}

export async function listIssuedQuotes(companyId: string): Promise<IssuedQuoteRecord[]> {
  const db = await openAppDb();
  const rows = await requestToPromise(
    db.transaction(ISSUED_QUOTE_STORE).objectStore(ISSUED_QUOTE_STORE).index("companyId").getAll(companyId),
  );
  db.close();
  return rows as IssuedQuoteRecord[];
}

export async function rememberIssuedQuote(record: IssuedQuoteRecord): Promise<void> {
  const db = await openAppDb();
  const tx = db.transaction(ISSUED_QUOTE_STORE, "readwrite");
  tx.objectStore(ISSUED_QUOTE_STORE).put(record);
  await txDone(tx);
  db.close();
}

export async function forgetIssuedQuote(id: string): Promise<void> {
  const db = await openAppDb();
  const tx = db.transaction(ISSUED_QUOTE_STORE, "readwrite");
  tx.objectStore(ISSUED_QUOTE_STORE).delete(id);
  await txDone(tx);
  db.close();
}

/** ดาวน์โหลดอย่างเดียวไม่นับเลข — ล้างคิวเลขที่ร่างในเครื่อง */
export async function purgeUnsavedIssuedDocs(companyId: string): Promise<void> {
  for (const row of await listIssuedQuotes(companyId)) {
    if (!row.driveFileId?.trim()) await forgetIssuedQuote(row.id);
  }
  for (const row of await listIssuedPos(companyId)) {
    if (!row.driveFileId?.trim()) await forgetIssuedPo(row.id);
  }
}
