import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import { dataUrlToBlob, isUsableImageBlob, keptCompanyImageBlob } from "@/lib/companies/blob-data-url";
import {
  rememberDeletedCompany,
  sheetCompanyDeletionBlocked,
} from "@/lib/companies/deleted-from-sheet";
import { companySheetRowPatch, type CompanySheetRowPatch } from "@/lib/companies/sheet-row";
import { SEED_COMPANY, SEED_LOGO_PATH } from "@/lib/companies/seed";
import { COMPANY_STORE, ISSUED_PO_STORE, ISSUED_QUOTE_STORE, openAppDb } from "@/lib/offline/db";
import type { CompanyDocNumberRules } from "@/lib/po/doc-number-rules";
import { defaultCompanyDocNumberRules } from "@/lib/po/doc-number-rules";
import { storedCompanyIdentifierScalars } from "@/lib/format/stored-identifiers";
import { normalizeIssuedDocLayoutId, type IssuedDocLayoutId } from "@/lib/po/issued-doc-layouts";
import type { IssuedDocKind } from "@/lib/po/sales-doc-mode";
import { foldBranchNameIntoBranch } from "@/lib/party-branch";
import { issuedDocTabTitle } from "@/lib/sheets/issued-doc-tabs";

export type CompanyRecord = {
  id: string;
  legalName: string;
  branch: string;
  branchCode: string;
  address: string;
  phone: string;
  taxId: string;
  email: string;
  paymentTerms: string;
  /** ชื่อผู้ออกเอกสารหลัก — ค่าตั้งต้นช่องลายเซ็นบริษัทบน PO/PQT ฯลฯ */
  buyerName: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
  promptPayId: string;
  /** รูป QR พร้อมเพย์บน PDF (ถ้ามี) `null` = ลบรูปที่บันทึกไว้ */
  promptPayQr?: Blob | null;
  quoteValidityText: string;
  quoteDepositTerms: string;
  quoteWorkScope: string;
  logo?: Blob | null;
  /** ลายเซ็นผู้ออกเอกสารหลัก (ค่าตั้งต้นช่องลายเซ็นบนเอกสารออก) `null` = ลบรูปที่บันทึกไว้ */
  signature?: Blob | null;
  docNumberRules?: CompanyDocNumberRules;
  /** รูปแบบหน้า PDF เอกสารออก — ซิงก์ชีตผ่านคอลัมน์ website */
  issuedDocLayout?: IssuedDocLayoutId;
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
  kind?: IssuedDocKind;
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

function hydrateCompany(record: CompanyRecord): CompanyRecord {
  const legacyName = (record as CompanyRecord & { branchName?: string }).branchName ?? "";
  return storedCompanyIdentifierScalars({
    ...record,
    branch: foldBranchNameIntoBranch(record.branch ?? "", legacyName),
    branchCode: record.branchCode ?? "",
    bankName: record.bankName ?? "",
    bankAccountNumber: record.bankAccountNumber ?? "",
    bankAccountName: record.bankAccountName ?? "",
    promptPayId: record.promptPayId ?? "",
    quoteValidityText: record.quoteValidityText ?? "",
    quoteDepositTerms: record.quoteDepositTerms ?? "",
    quoteWorkScope: record.quoteWorkScope ?? "",
    docNumberRules: record.docNumberRules ?? defaultCompanyDocNumberRules(),
    issuedDocLayout: normalizeIssuedDocLayoutId(record.issuedDocLayout),
  });
}

let companiesListCache: CompanyRecord[] | null = null;

function bustCompaniesListCache() {
  companiesListCache = null;
}

export async function listCompanies(): Promise<CompanyRecord[]> {
  if (companiesListCache) return companiesListCache;
  const db = await openAppDb();
  const rows = await requestToPromise(db.transaction(COMPANY_STORE).objectStore(COMPANY_STORE).getAll());
  companiesListCache = (rows as CompanyRecord[]).map(hydrateCompany).sort(byName);
  return companiesListCache;
}

export async function saveCompany(record: CompanyRecord): Promise<void> {
  const normalized = storedCompanyIdentifierScalars(record);
  const db = await openAppDb();
  const tx = db.transaction(COMPANY_STORE, "readwrite");
  const store = tx.objectStore(COMPANY_STORE);
  const prior = (await requestToPromise(store.get(normalized.id))) as CompanyRecord | undefined;
  if (record.isDefault) {
    const all = (await requestToPromise(store.getAll())) as CompanyRecord[];
    for (const row of all) {
      if (row.id !== normalized.id && row.isDefault) store.put({ ...row, isDefault: false });
    }
  }
  store.put({
    ...normalized,
    logo: keptCompanyImageBlob(normalized.logo, prior?.logo),
    signature: keptCompanyImageBlob(normalized.signature, prior?.signature),
    promptPayQr: keptCompanyImageBlob(normalized.promptPayQr, prior?.promptPayQr),
  });
  await txDone(tx);
  bustCompaniesListCache();
}

export { forgetDeletedCompany } from "@/lib/companies/deleted-from-sheet";

export async function deleteCompany(id: string): Promise<void> {
  const db = await openAppDb();
  const tx = db.transaction(COMPANY_STORE, "readwrite");
  const store = tx.objectStore(COMPANY_STORE);
  const all = (await requestToPromise(store.getAll())) as CompanyRecord[];
  const target = all.find((row) => row.id === id);
  if (target) rememberDeletedCompany(target);
  store.delete(id);
  if (target?.isDefault) {
    const next = all.find((row) => row.id !== id);
    if (next) store.put({ ...next, isDefault: true });
  }
  await txDone(tx);
  bustCompaniesListCache();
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

/** ข้อมูลบริษัทในเครื่องแสดงได้เฉพาะหลังเข้าสู่ระบบ */
export function ensureCompanies(signedIn: boolean): Promise<CompanyRecord[]> {
  if (!signedIn) return Promise.resolve([]);
  boot ??= seedCompanies();
  return boot.then(() => listCompanies());
}

export function resetCompaniesBoot(): void {
  boot = null;
}

function taxDigits(value: string): string {
  return value.replace(/\D/g, "");
}

function findCompanyForSheetPatch(local: CompanyRecord[], patch: CompanySheetRowPatch): CompanyRecord | undefined {
  const id = patch.id?.trim();
  if (id) {
    const byId = local.find((row) => row.id === id);
    if (byId) return byId;
  }
  const tax = taxDigits(patch.taxId);
  const branchKey = `${patch.branch.trim()}|${patch.branchCode.trim()}`;
  if (tax.length === 13) {
    const matches = local.filter(
      (row) => taxDigits(row.taxId) === tax && `${row.branch.trim()}|${row.branchCode.trim()}` === branchKey,
    );
    if (matches.length === 1) return matches[0];
  }
  const matches = local.filter(
    (row) =>
      row.legalName.trim() === patch.legalName.trim() &&
      `${row.branch.trim()}|${row.branchCode.trim()}` === branchKey,
  );
  if (matches.length === 1) return matches[0];
  return undefined;
}

function applyNonemptyScalars(local: CompanyRecord, patch: CompanySheetRowPatch): CompanyRecord {
  return {
    ...local,
    legalName: patch.legalName.trim() || local.legalName,
    taxId: patch.taxId.trim() || local.taxId,
    address: patch.address.trim() || local.address,
    phone: patch.phone.trim() || local.phone,
    email: patch.email.trim() || local.email,
    branch: patch.branch.trim() || local.branch,
    branchCode: patch.branchCode.trim() || local.branchCode,
    buyerName: patch.buyerName.trim() || local.buyerName,
    paymentTerms: patch.paymentTerms.trim() || local.paymentTerms,
    bankName: patch.bankName.trim() || local.bankName,
    bankAccountNumber: patch.bankAccountNumber.trim() || local.bankAccountNumber,
    bankAccountName: patch.bankAccountName.trim() || local.bankAccountName,
    promptPayId: patch.promptPayId.trim() || local.promptPayId,
    quoteValidityText: patch.quoteValidityText.trim() || local.quoteValidityText,
    quoteDepositTerms: patch.quoteDepositTerms.trim() || local.quoteDepositTerms,
    quoteWorkScope: patch.quoteWorkScope.trim() || local.quoteWorkScope,
    createdAt: patch.createdAt?.trim() || local.createdAt,
    issuedDocLayout: patch.issuedDocLayout ?? local.issuedDocLayout,
  };
}

async function applyImageFromDataUrl(
  local: CompanyRecord,
  dataUrl: string | undefined,
  key: "logo" | "signature" | "promptPayQr",
): Promise<CompanyRecord> {
  const trimmed = dataUrl?.trim() ?? "";
  if (!trimmed) return local;
  const blob = await dataUrlToBlob(trimmed);
  return isUsableImageBlob(blob) ? { ...local, [key]: blob } : local;
}

/** ผสานแถวชีต — เน้น docNumberRules ให้ตรงข้ามเครื่อง */
export async function mergeCompaniesFromSheetRows(rows: Record<string, string>[]): Promise<number> {
  const local = await listCompanies();
  const now = new Date().toISOString();
  let merged = 0;
  for (const row of rows) {
    const patch = companySheetRowPatch(row);
    if (!patch) continue;
    if (sheetCompanyDeletionBlocked(patch)) continue;
    const existing = findCompanyForSheetPatch(local, patch);
    if (existing) {
      let next = applyNonemptyScalars(existing, patch);
      if (patch.docNumberRules) next.docNumberRules = patch.docNumberRules;
      next = await applyImageFromDataUrl(next, patch.promptPayQrDataUrl, "promptPayQr");
      next = await applyImageFromDataUrl(next, patch.logoDataUrl, "logo");
      next = await applyImageFromDataUrl(next, patch.signatureDataUrl, "signature");
      next = {
        ...next,
        logo: keptCompanyImageBlob(next.logo, existing.logo),
        signature: keptCompanyImageBlob(next.signature, existing.signature),
        promptPayQr: keptCompanyImageBlob(next.promptPayQr, existing.promptPayQr),
      };
      next.updatedAt = now;
      await saveCompany(next);
      merged += 1;
      continue;
    }
    if (!patch.id.trim()) continue;
    let imported: CompanyRecord = {
      ...emptyCompany(),
      id: patch.id.trim(),
      legalName: patch.legalName,
      taxId: patch.taxId,
      address: patch.address,
      phone: patch.phone,
      email: patch.email,
      branch: patch.branch || "สำนักงานใหญ่",
      branchCode: patch.branchCode || (patch.branch === "สำนักงานใหญ่" || !patch.branch ? "00000" : ""),
      buyerName: patch.buyerName,
      paymentTerms: patch.paymentTerms,
      bankName: patch.bankName,
      bankAccountNumber: patch.bankAccountNumber,
      bankAccountName: patch.bankAccountName,
      promptPayId: patch.promptPayId,
      quoteValidityText: patch.quoteValidityText,
      quoteDepositTerms: patch.quoteDepositTerms,
      quoteWorkScope: patch.quoteWorkScope,
      docNumberRules: patch.docNumberRules ?? defaultCompanyDocNumberRules(),
      issuedDocLayout: patch.issuedDocLayout ?? "classic",
      isDefault: local.length === 0,
      createdAt: patch.createdAt ?? now,
      updatedAt: now,
    };
    imported = await applyImageFromDataUrl(imported, patch.promptPayQrDataUrl, "promptPayQr");
    imported = await applyImageFromDataUrl(imported, patch.logoDataUrl, "logo");
    imported = await applyImageFromDataUrl(imported, patch.signatureDataUrl, "signature");
    await saveCompany(imported);
    local.push(imported);
    merged += 1;
  }
  return merged;
}

export function emptyCompany(): CompanyRecord {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    legalName: "",
    branch: "สำนักงานใหญ่",
    branchCode: "00000",
    address: "",
    phone: "",
    taxId: "",
    email: "",
    paymentTerms: "",
    buyerName: "",
    bankName: "",
    bankAccountNumber: "",
    bankAccountName: "",
    promptPayId: "",
    quoteValidityText: "",
    quoteDepositTerms: "",
    quoteWorkScope: "",
    docNumberRules: defaultCompanyDocNumberRules(),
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
  return rows as IssuedPoRecord[];
}

export async function rememberIssuedPo(record: IssuedPoRecord): Promise<void> {
  const db = await openAppDb();
  const tx = db.transaction(ISSUED_PO_STORE, "readwrite");
  tx.objectStore(ISSUED_PO_STORE).put(record);
  await txDone(tx);
}

export async function forgetIssuedPo(id: string): Promise<void> {
  const db = await openAppDb();
  const tx = db.transaction(ISSUED_PO_STORE, "readwrite");
  tx.objectStore(ISSUED_PO_STORE).delete(id);
  await txDone(tx);
}

export async function listIssuedQuotes(companyId: string): Promise<IssuedQuoteRecord[]> {
  const db = await openAppDb();
  const rows = await requestToPromise(
    db.transaction(ISSUED_QUOTE_STORE).objectStore(ISSUED_QUOTE_STORE).index("companyId").getAll(companyId),
  );
  return rows as IssuedQuoteRecord[];
}

export async function rememberIssuedQuote(record: IssuedQuoteRecord): Promise<void> {
  const db = await openAppDb();
  const tx = db.transaction(ISSUED_QUOTE_STORE, "readwrite");
  tx.objectStore(ISSUED_QUOTE_STORE).put(record);
  await txDone(tx);
}

export async function forgetIssuedQuote(id: string): Promise<void> {
  const db = await openAppDb();
  const tx = db.transaction(ISSUED_QUOTE_STORE, "readwrite");
  tx.objectStore(ISSUED_QUOTE_STORE).delete(id);
  await txDone(tx);
}

/** ยกเลิกเอกสารแล้วต้องลบเลขที่ในเครื่อง เพื่อให้ลำดับถัดไปใช้เลขที่ว่างได้ */
export async function forgetIssuedDocLocal(kind: string, salesDocId: string): Promise<void> {
  const id = salesDocId.trim();
  if (!id || id.startsWith("drive:") || id.startsWith("purchase:")) return;
  if (kind === "po") await forgetIssuedPo(id);
  else await forgetIssuedQuote(id);
}

export async function rememberIssuedDocsFromSnapshot(
  snapshot: { tabs: Record<string, Record<string, string>[]> },
  driveFileIds: string[],
): Promise<void> {
  const driveFileId = driveFileIds[0]?.trim() ?? "";
  for (const kind of ISSUED_DOC_KINDS) {
    const tab = issuedDocTabTitle(kind);
    if (!tab) continue;
    for (const row of snapshot.tabs[tab] ?? []) {
      const id = (row.doc_id ?? "").trim();
      const number = (row.doc_number ?? "").trim();
      const companyId = id.includes(":") ? id.slice(0, id.indexOf(":")) : "";
      if (!id || !number || !companyId) continue;
      const driveUrl = (row.drive_url ?? "").trim() || undefined;
      if (kind === "po") {
        await rememberIssuedPo({
          id,
          companyId,
          number,
          docDate: (row.doc_date ?? "").trim(),
          supplierName: (row.counterparty_name ?? "").trim(),
          driveUrl,
          driveFileId: driveFileId || undefined,
          createdAt: (row.created_at ?? "").trim() || new Date().toISOString(),
        });
      } else {
        await rememberIssuedQuote({
          id,
          companyId,
          kind,
          number,
          docDate: (row.doc_date ?? "").trim(),
          customerName: (row.counterparty_name ?? "").trim(),
          driveUrl,
          driveFileId: driveFileId || undefined,
          createdAt: (row.created_at ?? "").trim() || new Date().toISOString(),
        });
      }
    }
  }
}

/** ดาวน์โหลดอย่างเดียวไม่นับเลข — ล้างคิวเลขที่ร่างในเครื่อง */
export async function purgeUnsavedIssuedDocs(companyId: string, kind: IssuedDocKind): Promise<void> {
  if (kind === "po") {
    for (const row of await listIssuedPos(companyId)) {
      if (!row.driveFileId?.trim()) await forgetIssuedPo(row.id);
    }
    return;
  }
  for (const row of await listIssuedQuotes(companyId)) {
    const rowKind = row.kind ?? "pqt";
    if (rowKind === kind && !row.driveFileId?.trim()) await forgetIssuedQuote(row.id);
  }
}
