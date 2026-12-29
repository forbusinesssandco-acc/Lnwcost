import {
  ensureCompanies,
  listCompanies,
  mergeCompaniesFromSheetRows,
  peekCachedCompaniesList,
  type CompanyRecord,
} from "@/lib/companies/store";
import { activeCompanyAccount, requireCompanyAccount } from "@/lib/companies/account-db";
import { cachedClientFetch, invalidateSpreadsheetClientCache } from "@/lib/sheets/client-fetch-cache";
import { pushCompaniesToSheet } from "@/lib/sheets/push-companies";

function companiesPullKey(spreadsheetId: string) {
  return `sheet:${spreadsheetId.trim()}:companies`;
}

/** ชีตในรายการลิงก์ถูกลบหรือไม่มีสิทธิ์ — ไม่ reconcile ต่อ */
export class LinkedSheetNotFoundError extends Error {
  readonly spreadsheetId: string;
  constructor(spreadsheetId: string) {
    super("linked_sheet_not_found");
    this.name = "LinkedSheetNotFoundError";
    this.spreadsheetId = spreadsheetId.trim();
  }
}

function assertSheetResponse(id: string, response: Response) {
  if (response.status === 404) throw new LinkedSheetNotFoundError(id);
}

export function clearWorkbookReconcileSession(spreadsheetId: string) {
  if (typeof sessionStorage === "undefined") return;
  sessionStorage.removeItem(workbookReconcileSessionKey(spreadsheetId.trim()));
}

/** ชีตใหม่หรือเพิ่งเชื่อม — migrate/ซ่อม แล้ว push บริษัทจากเครื่องลงชีต */
export async function bootstrapCompaniesOnSheet(spreadsheetId: string): Promise<void> {
  const id = spreadsheetId.trim();
  if (!id) return;
  const accountId = requireCompanyAccount();
  invalidateSpreadsheetClientCache(id);
  clearWorkbookReconcileSession(id);
  await reconcileCompaniesSheet(id);
  if (activeCompanyAccount() === accountId && typeof sessionStorage !== "undefined") {
    sessionStorage.setItem(workbookReconcileSessionKey(id), "1");
  }
}

export async function pullCompaniesFromSheet(spreadsheetId: string): Promise<number> {
  const id = spreadsheetId.trim();
  if (!id) return 0;
  const accountId = requireCompanyAccount();
  return cachedClientFetch(`${accountId}:${companiesPullKey(id)}`, async () => {
    const response = await fetch(`/api/sheets/companies?spreadsheetId=${encodeURIComponent(id)}`);
    const data = (await response.json().catch(() => ({}))) as { error?: string; rows?: Record<string, string>[] };
    if (!response.ok) {
      assertSheetResponse(id, response);
      return 0;
    }
    if (activeCompanyAccount() !== accountId) return 0;
    return mergeCompaniesFromSheetRows(data.rows ?? []);
  });
}

export async function reorderColumnsOnSheet(
  spreadsheetId: string,
): Promise<{ spreadsheets: Record<string, { tabs: string[]; skipped: string[] }> }> {
  const id = spreadsheetId.trim();
  if (!id) return { spreadsheets: {} };
  const response = await fetch("/api/sheets/reorder-columns", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spreadsheetId: id }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    spreadsheets?: Record<string, { tabs: string[]; skipped: string[] }>;
    error?: string;
  };
  if (!response.ok) {
    assertSheetResponse(id, response);
    throw new Error(data.error ?? "เรียงคอลัมน์บนชีตไม่สำเร็จ");
  }
  invalidateSpreadsheetClientCache(id);
  return { spreadsheets: data.spreadsheets ?? {} };
}

export async function migrateThaiAddressesOnSheet(
  spreadsheetId: string,
): Promise<{ updated: number; report: Record<string, number> }> {
  const id = spreadsheetId.trim();
  if (!id) return { updated: 0, report: {} };
  const response = await fetch("/api/sheets/migrate-thai-addresses", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spreadsheetId: id }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    updated?: number;
    report?: Record<string, number>;
    error?: string;
  };
  if (!response.ok) {
    assertSheetResponse(id, response);
    throw new Error(data.error ?? "ปรับที่อยู่บนชีตไม่สำเร็จ");
  }
  invalidateSpreadsheetClientCache(id);
  return { updated: data.updated ?? 0, report: data.report ?? {} };
}

export async function migrateIdentifierDigitsOnSheet(
  spreadsheetId: string,
): Promise<{ updated: number; report: Record<string, number> }> {
  const id = spreadsheetId.trim();
  if (!id) return { updated: 0, report: {} };
  const response = await fetch("/api/sheets/migrate-identifier-digits", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spreadsheetId: id }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    updated?: number;
    report?: Record<string, number>;
    error?: string;
  };
  if (!response.ok) throw new Error(data.error ?? "ปรับรูปแบบตัวเลขบนชีตไม่สำเร็จ");
  invalidateSpreadsheetClientCache(id);
  return { updated: data.updated ?? 0, report: data.report ?? {} };
}

export async function repairCompaniesOnSheet(spreadsheetId: string): Promise<number> {
  const id = spreadsheetId.trim();
  if (!id) return 0;
  const response = await fetch("/api/sheets/repair", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spreadsheetId: id }),
  });
  const data = (await response.json().catch(() => ({}))) as { removed?: number; error?: string };
  if (!response.ok) {
    assertSheetResponse(id, response);
    throw new Error(data.error ?? "ตรวจชีตไม่สำเร็จ");
  }
  invalidateSpreadsheetClientCache(id);
  return data.removed ?? 0;
}

/** ตัดแถวซ้ำบนชีต ดึงกลับเครื่อง แล้ว push บริษัทในแอปให้ตรงแถวเดียว */
async function workbookReconcileMarked(spreadsheetId: string): Promise<boolean> {
  const response = await fetch(
    `/api/sheets/reconcile-mark?spreadsheetId=${encodeURIComponent(spreadsheetId)}`,
  );
  if (!response.ok) return false;
  const data = (await response.json().catch(() => ({}))) as { done?: boolean };
  return data.done === true;
}

async function markWorkbookReconciled(spreadsheetId: string): Promise<void> {
  const response = await fetch("/api/sheets/reconcile-mark", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spreadsheetId }),
  });
  if (!response.ok) throw new Error("stamp_failed");
}

export async function reconcileCompaniesSheet(
  spreadsheetId: string,
  options?: { migrateIdentifierDigits?: boolean },
): Promise<{
  removed: number;
  pushed: boolean;
  identifierCellsUpdated?: number;
  addressCellsUpdated?: number;
}> {
  const id = spreadsheetId.trim();
  if (!id) return { removed: 0, pushed: false };
  const accountId = requireCompanyAccount();
  const assertAccount = () => {
    if (activeCompanyAccount() !== accountId) throw new Error("company_account_changed");
  };
  if (!options?.migrateIdentifierDigits) {
    const marked = await workbookReconcileMarked(id);
    assertAccount();
    if (marked) return { removed: 0, pushed: false };
  }
  let identifierCellsUpdated: number | undefined;
  if (options?.migrateIdentifierDigits) {
    const migrated = await migrateIdentifierDigitsOnSheet(id);
    assertAccount();
    identifierCellsUpdated = migrated.updated;
  }
  try {
    await reorderColumnsOnSheet(id);
    assertAccount();
  } catch (error) {
    assertAccount();
    if (error instanceof LinkedSheetNotFoundError) throw error;
    /* เรียงคอลัมน์ไม่สำเร็จยัง reconcile ต่อได้ */
  }
  let addressOk = true;
  let addressCellsUpdated: number | undefined;
  try {
    const migratedAddresses = await migrateThaiAddressesOnSheet(id);
    assertAccount();
    addressCellsUpdated = migratedAddresses.updated;
  } catch (error) {
    assertAccount();
    if (error instanceof LinkedSheetNotFoundError) throw error;
    addressOk = false;
  }
  assertAccount();
  const removed = await repairCompaniesOnSheet(id);
  assertAccount();
  await pullCompaniesFromSheet(id);
  assertAccount();
  const pushed = await pushCompaniesToSheet(id);
  assertAccount();
  if (addressOk) {
    try {
      await markWorkbookReconciled(id);
    } catch {
      /* next session retries until the mark sticks */
    }
  }
  return { removed, pushed, identifierCellsUpdated, addressCellsUpdated };
}

/** โหลดจาก IndexedDB แล้วดึง doc_number_rules จากชีตเมื่อเชื่อมอยู่ */
export async function ensureCompaniesWithSheet(
  spreadsheetId: string | undefined,
  signedIn: boolean,
  options?: { reconcile?: boolean },
): Promise<Awaited<ReturnType<typeof ensureCompanies>>> {
  if (!signedIn) return [];
  const accountId = requireCompanyAccount();
  await ensureCompanies(true);
  if (activeCompanyAccount() !== accountId) return [];
  if (spreadsheetId?.trim()) {
    try {
      if (options?.reconcile) {
        const key = workbookReconcileSessionKey(spreadsheetId);
        const done = typeof sessionStorage !== "undefined" && sessionStorage.getItem(key);
        if (!done) {
          await reconcileCompaniesSheet(spreadsheetId);
          if (activeCompanyAccount() === accountId && typeof sessionStorage !== "undefined") sessionStorage.setItem(key, "1");
        } else {
          await pullCompaniesFromSheet(spreadsheetId);
        }
      } else {
        await pullCompaniesFromSheet(spreadsheetId);
      }
    } catch (error) {
      if (error instanceof LinkedSheetNotFoundError) {
        clearWorkbookReconcileSession(spreadsheetId);
        throw error;
      }
      /* offline / auth — ใช้ค่าในเครื่อง */
    }
  }
  if (activeCompanyAccount() !== accountId) return [];
  return listCompanies(accountId);
}

function workbookReconcileSessionKey(spreadsheetId: string) {
  return `lnwcost:workbook-reconcile:thai-addr-v2:${spreadsheetId.trim()}`;
}

const settingsCompaniesInflight = new Map<string, Promise<CompanyRecord[]>>();
const settingsReconcileInflight = new Map<string, Promise<void>>();

function scheduleSettingsReconcile(
  spreadsheetId: string,
  accountId: string,
  onRows?: (rows: CompanyRecord[]) => void,
  onSheetNotFound?: (spreadsheetId: string) => void,
): void {
  const id = spreadsheetId.trim();
  if (!id) return;
  const reconcileKey = workbookReconcileSessionKey(id);
  if (typeof sessionStorage !== "undefined" && sessionStorage.getItem(reconcileKey)) return;
  const inflightKey = `${accountId}:${id}`;
  if (settingsReconcileInflight.has(inflightKey)) return;
  const job = (async () => {
    try {
      if (typeof sessionStorage !== "undefined" && sessionStorage.getItem(reconcileKey)) return;
      await reconcileCompaniesSheet(id);
      if (activeCompanyAccount() !== accountId) return;
      if (typeof sessionStorage !== "undefined") sessionStorage.setItem(reconcileKey, "1");
      const rows = await listCompanies(accountId);
      if (activeCompanyAccount() !== accountId) return;
      onRows?.(rows);
    } catch (error) {
      if (activeCompanyAccount() !== accountId) return;
      if (error instanceof LinkedSheetNotFoundError) {
        clearWorkbookReconcileSession(spreadsheetId);
        onSheetNotFound?.(error.spreadsheetId);
      }
    }
  })().finally(() => {
    if (settingsReconcileInflight.get(inflightKey) === job) settingsReconcileInflight.delete(inflightKey);
  });
  settingsReconcileInflight.set(inflightKey, job);
}

/** ตั้งค่า: แสดงจากเครื่องก่อน ดึงชีต แล้ว reconcile ครั้งเดียวต่อเซสชันในพื้นหลัง */
export function loadSettingsCompanies(
  spreadsheetId: string | undefined,
  signedIn: boolean,
  onRows?: (rows: CompanyRecord[]) => void,
  onSheetNotFound?: (spreadsheetId: string) => void,
): Promise<CompanyRecord[]> {
  const key = `${activeCompanyAccount()}:${signedIn ? 1 : 0}:${spreadsheetId?.trim() ?? ""}`;
  const pending = settingsCompaniesInflight.get(key);
  if (pending) return pending;
  const accountId = signedIn ? requireCompanyAccount() : "";

  const run = (async () => {
    if (!signedIn) {
      onRows?.([]);
      return [];
    }
    const cached = peekCachedCompaniesList(accountId);
    if (cached) onRows?.(cached);
    const local = await ensureCompanies(true);
    if (activeCompanyAccount() !== accountId) return [];
    onRows?.(local);
    if (!spreadsheetId?.trim()) return local;

    let rows = local;
    try {
      await pullCompaniesFromSheet(spreadsheetId);
      if (activeCompanyAccount() !== accountId) return [];
      rows = await listCompanies(accountId);
      if (activeCompanyAccount() !== accountId) return [];
      onRows?.(rows);
    } catch (error) {
      if (activeCompanyAccount() !== accountId) return [];
      if (error instanceof LinkedSheetNotFoundError) {
        onSheetNotFound?.(error.spreadsheetId);
        return local;
      }
      return local;
    }

    scheduleSettingsReconcile(spreadsheetId, accountId, onRows, onSheetNotFound);
    return rows;
  })().finally(() => {
    if (settingsCompaniesInflight.get(key) === run) settingsCompaniesInflight.delete(key);
  });

  settingsCompaniesInflight.set(key, run);
  return run;
}

const editorCompaniesInflight = new Map<string, Promise<CompanyRecord[]>>();

/**
 * PoForm — `onRows` อัปเดต IndexedDB/list ระหว่างโหลด; ช่อง #po-company ว่างจน promise จบ (`companiesFieldReady`).
 * ดึงชีตเท่านั้น ไม่ reconcile (ต่างจาก `loadSettingsCompanies`).
 */
export function loadEditorCompanies(
  spreadsheetId: string | undefined,
  signedIn: boolean,
  onRows?: (rows: CompanyRecord[]) => void,
): Promise<CompanyRecord[]> {
  const key = `editor:${activeCompanyAccount()}:${signedIn ? 1 : 0}:${spreadsheetId?.trim() ?? ""}`;
  const pending = editorCompaniesInflight.get(key);
  if (pending) return pending;
  const accountId = signedIn ? requireCompanyAccount() : "";

  const run = (async () => {
    if (!signedIn) {
      onRows?.([]);
      return [];
    }
    const local = await ensureCompanies(true);
    if (activeCompanyAccount() !== accountId) return [];
    onRows?.(local);
    if (!spreadsheetId?.trim()) return local;
    try {
      await pullCompaniesFromSheet(spreadsheetId);
      if (activeCompanyAccount() !== accountId) return [];
      const rows = await listCompanies(accountId);
      if (activeCompanyAccount() !== accountId) return [];
      onRows?.(rows);
      return rows;
    } catch (error) {
      if (activeCompanyAccount() !== accountId) return [];
      if (error instanceof LinkedSheetNotFoundError) return local;
      return local;
    }
  })().finally(() => {
    if (editorCompaniesInflight.get(key) === run) editorCompaniesInflight.delete(key);
  });

  editorCompaniesInflight.set(key, run);
  return run;
}
