import { ensureCompanies, listCompanies, mergeCompaniesFromSheetRows, type CompanyRecord } from "@/lib/companies/store";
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
  invalidateSpreadsheetClientCache(id);
  clearWorkbookReconcileSession(id);
  await reconcileCompaniesSheet(id);
  if (typeof sessionStorage !== "undefined") {
    sessionStorage.setItem(workbookReconcileSessionKey(id), "1");
  }
}

export async function pullCompaniesFromSheet(spreadsheetId: string): Promise<number> {
  const id = spreadsheetId.trim();
  if (!id) return 0;
  return cachedClientFetch(companiesPullKey(id), async () => {
    const response = await fetch(`/api/sheets/companies?spreadsheetId=${encodeURIComponent(id)}`);
    const data = (await response.json().catch(() => ({}))) as { error?: string; rows?: Record<string, string>[] };
    if (!response.ok) {
      assertSheetResponse(id, response);
      return 0;
    }
    return mergeCompaniesFromSheetRows(data.rows ?? []);
  });
}

export async function removeThaiLabelRowsOnSheet(spreadsheetId: string): Promise<{ removedTabs: string[] }> {
  const id = spreadsheetId.trim();
  if (!id) return { removedTabs: [] };
  const response = await fetch("/api/sheets/remove-thai-label-rows", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spreadsheetId: id }),
  });
  const data = (await response.json().catch(() => ({}))) as { removedTabs?: string[]; error?: string };
  if (!response.ok) throw new Error(data.error ?? "ลบแถวหัวภาษาไทยบนชีตไม่สำเร็จ");
  invalidateSpreadsheetClientCache(id);
  return { removedTabs: data.removedTabs ?? [] };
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
  if (!options?.migrateIdentifierDigits && (await workbookReconcileMarked(id))) {
    return { removed: 0, pushed: false };
  }
  let identifierCellsUpdated: number | undefined;
  if (options?.migrateIdentifierDigits) {
    const migrated = await migrateIdentifierDigitsOnSheet(id);
    identifierCellsUpdated = migrated.updated;
  }
  try {
    await reorderColumnsOnSheet(id);
  } catch (error) {
    if (error instanceof LinkedSheetNotFoundError) throw error;
    /* เรียงคอลัมน์ไม่สำเร็จยัง reconcile ต่อได้ */
  }
  let addressOk = true;
  let addressCellsUpdated: number | undefined;
  try {
    const migratedAddresses = await migrateThaiAddressesOnSheet(id);
    addressCellsUpdated = migratedAddresses.updated;
  } catch (error) {
    if (error instanceof LinkedSheetNotFoundError) throw error;
    addressOk = false;
  }
  const removed = await repairCompaniesOnSheet(id);
  await pullCompaniesFromSheet(id);
  const pushed = await pushCompaniesToSheet(id);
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
  await ensureCompanies(true);
  if (spreadsheetId?.trim()) {
    try {
      if (options?.reconcile) {
        const key = workbookReconcileSessionKey(spreadsheetId);
        const done = typeof sessionStorage !== "undefined" && sessionStorage.getItem(key);
        if (!done) {
          await reconcileCompaniesSheet(spreadsheetId);
          if (typeof sessionStorage !== "undefined") sessionStorage.setItem(key, "1");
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
  return listCompanies();
}

function workbookReconcileSessionKey(spreadsheetId: string) {
  return `lnwcost:workbook-reconcile:thai-addr-v2:${spreadsheetId.trim()}`;
}

const settingsCompaniesInflight = new Map<string, Promise<CompanyRecord[]>>();

/** ตั้งค่า: แสดงจากเครื่องก่อน ดึงชีต แล้ว reconcile ครั้งเดียวต่อเซสชันในพื้นหลัง */
export function loadSettingsCompanies(
  spreadsheetId: string | undefined,
  signedIn: boolean,
  onRows?: (rows: CompanyRecord[]) => void,
  onSheetNotFound?: (spreadsheetId: string) => void,
): Promise<CompanyRecord[]> {
  const key = `${signedIn ? 1 : 0}:${spreadsheetId?.trim() ?? ""}`;
  const pending = settingsCompaniesInflight.get(key);
  if (pending) return pending;

  const run = (async () => {
    if (!signedIn) {
      onRows?.([]);
      return [];
    }
    const local = await ensureCompanies(true);
    onRows?.(local);
    if (!spreadsheetId?.trim()) return local;

    let rows = local;
    try {
      await pullCompaniesFromSheet(spreadsheetId);
      rows = await listCompanies();
      onRows?.(rows);
    } catch (error) {
      if (error instanceof LinkedSheetNotFoundError) {
        onSheetNotFound?.(error.spreadsheetId);
        return local;
      }
      return local;
    }

    const reconcileKey = workbookReconcileSessionKey(spreadsheetId);
    if (typeof sessionStorage !== "undefined" && sessionStorage.getItem(reconcileKey)) return rows;

    try {
      await reconcileCompaniesSheet(spreadsheetId);
      if (typeof sessionStorage !== "undefined") sessionStorage.setItem(reconcileKey, "1");
      rows = await listCompanies();
      onRows?.(rows);
    } catch (error) {
      if (error instanceof LinkedSheetNotFoundError) {
        clearWorkbookReconcileSession(spreadsheetId);
        onSheetNotFound?.(error.spreadsheetId);
      }
      /* offline / auth */
    }
    return rows;
  })().finally(() => {
    if (settingsCompaniesInflight.get(key) === run) settingsCompaniesInflight.delete(key);
  });

  settingsCompaniesInflight.set(key, run);
  return run;
}

const editorCompaniesInflight = new Map<string, Promise<CompanyRecord[]>>();

/** ตัวแก้ไขเอกสาร — แสดงจากเครื่องทันที ดึงชีตเท่านั้น (ไม่ reconcile) */
export function loadEditorCompanies(
  spreadsheetId: string | undefined,
  signedIn: boolean,
  onRows?: (rows: CompanyRecord[]) => void,
): Promise<CompanyRecord[]> {
  const key = `editor:${signedIn ? 1 : 0}:${spreadsheetId?.trim() ?? ""}`;
  const pending = editorCompaniesInflight.get(key);
  if (pending) return pending;

  const run = (async () => {
    if (!signedIn) {
      onRows?.([]);
      return [];
    }
    const local = await ensureCompanies(true);
    onRows?.(local);
    if (!spreadsheetId?.trim()) return local;
    try {
      await pullCompaniesFromSheet(spreadsheetId);
      const rows = await listCompanies();
      onRows?.(rows);
      return rows;
    } catch (error) {
      if (error instanceof LinkedSheetNotFoundError) return local;
      return local;
    }
  })().finally(() => {
    if (editorCompaniesInflight.get(key) === run) editorCompaniesInflight.delete(key);
  });

  editorCompaniesInflight.set(key, run);
  return run;
}