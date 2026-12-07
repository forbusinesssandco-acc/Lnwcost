import { ensureCompanies, listCompanies, mergeCompaniesFromSheetRows, type CompanyRecord } from "@/lib/companies/store";
import { cachedClientFetch, invalidateSpreadsheetClientCache } from "@/lib/sheets/client-fetch-cache";
import { pushCompaniesToSheet } from "@/lib/sheets/push-companies";

function companiesPullKey(spreadsheetId: string) {
  return `sheet:${spreadsheetId.trim()}:companies`;
}

export async function pullCompaniesFromSheet(spreadsheetId: string): Promise<number> {
  const id = spreadsheetId.trim();
  if (!id) return 0;
  return cachedClientFetch(companiesPullKey(id), async () => {
    const response = await fetch(`/api/sheets/companies?spreadsheetId=${encodeURIComponent(id)}`);
    if (!response.ok) return 0;
    const data = (await response.json().catch(() => null)) as { rows?: Record<string, string>[] } | null;
    return mergeCompaniesFromSheetRows(data?.rows ?? []);
  });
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
  if (!response.ok) throw new Error(data.error ?? "ตรวจชีตไม่สำเร็จ");
  invalidateSpreadsheetClientCache(id);
  return data.removed ?? 0;
}

/** ตัดแถวซ้ำบนชีต ดึงกลับเครื่อง แล้ว push บริษัทในแอปให้ตรงแถวเดียว */
export async function reconcileCompaniesSheet(spreadsheetId: string): Promise<{ removed: number; pushed: boolean }> {
  const removed = await repairCompaniesOnSheet(spreadsheetId);
  await pullCompaniesFromSheet(spreadsheetId);
  const pushed = await pushCompaniesToSheet(spreadsheetId);
  return { removed, pushed };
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
    } catch {
      /* offline / auth — ใช้ค่าในเครื่อง */
    }
  }
  return listCompanies();
}

function workbookReconcileSessionKey(spreadsheetId: string) {
  return `lnwcost:workbook-reconcile:${spreadsheetId.trim()}`;
}

const settingsCompaniesInflight = new Map<string, Promise<CompanyRecord[]>>();

/** ตั้งค่า: แสดงจากเครื่องก่อน ดึงชีต แล้ว reconcile ครั้งเดียวต่อเซสชันในพื้นหลัง */
export function loadSettingsCompanies(
  spreadsheetId: string | undefined,
  signedIn: boolean,
  onRows?: (rows: CompanyRecord[]) => void,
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
    } catch {
      return local;
    }

    const reconcileKey = workbookReconcileSessionKey(spreadsheetId);
    if (typeof sessionStorage !== "undefined" && sessionStorage.getItem(reconcileKey)) return rows;

    try {
      await reconcileCompaniesSheet(spreadsheetId);
      if (typeof sessionStorage !== "undefined") sessionStorage.setItem(reconcileKey, "1");
      rows = await listCompanies();
      onRows?.(rows);
    } catch {
      /* offline / auth */
    }
    return rows;
  })().finally(() => {
    if (settingsCompaniesInflight.get(key) === run) settingsCompaniesInflight.delete(key);
  });

  settingsCompaniesInflight.set(key, run);
  return run;
}