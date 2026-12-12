export const SHEET_PRESENCE_GRACE_MS = 20_000;

const presenceCache = new Map<string, { at: number; ids: string[] }>();
export type PurchasePresence = {
  purchasedSourceDocIds: string[];
  purchasedItemIdsByDoc: Record<string, string[]>;
};

const purchasePresenceCache = new Map<string, { at: number; value: PurchasePresence }>();
const purchasePresenceInflight = new Map<string, Promise<PurchasePresence | null>>();
const sheetDocIdsInflight = new Map<string, Promise<Set<string> | null>>();

function shareInflight<T>(bucket: Map<string, Promise<T>>, key: string, work: () => Promise<T>): Promise<T> {
  const pending = bucket.get(key);
  if (pending) return pending;
  const run = work().finally(() => {
    if (bucket.get(key) === run) bucket.delete(key);
  });
  bucket.set(key, run);
  return run;
}

export function invalidateHomeImportSheetPresence(spreadsheetId: string): void {
  purchasePresenceCache.delete(spreadsheetId);
  presenceCache.delete(spreadsheetId);
}

export async function fetchPurchasePresence(spreadsheetId: string, force = false): Promise<PurchasePresence | null> {
  const hit = purchasePresenceCache.get(spreadsheetId);
  if (!force && hit && Date.now() - hit.at < SHEET_PRESENCE_GRACE_MS) return hit.value;
  // shortcut: force during an in-flight read reuses it; split the flight if a purchase can finish before this response.
  return shareInflight(purchasePresenceInflight, spreadsheetId, async () => {
    const response = await fetch(
      `/api/sheets/purchase?spreadsheetId=${encodeURIComponent(spreadsheetId)}`,
      { cache: "no-store" },
    );
    const data = (await response.json().catch(() => ({}))) as Partial<PurchasePresence> & { error?: string };
    if (!response.ok) return null;
    const value: PurchasePresence = {
      purchasedSourceDocIds: (data.purchasedSourceDocIds ?? []).filter(Boolean),
      purchasedItemIdsByDoc: data.purchasedItemIdsByDoc ?? {},
    };
    purchasePresenceCache.set(spreadsheetId, { at: Date.now(), value });
    return value;
  });
}

export async function fetchSheetDocIds(spreadsheetId: string, force = false): Promise<Set<string> | null> {
  const hit = presenceCache.get(spreadsheetId);
  if (!force && hit && Date.now() - hit.at < SHEET_PRESENCE_GRACE_MS) return new Set(hit.ids);
  return shareInflight(sheetDocIdsInflight, spreadsheetId, async () => {
    const response = await fetch(
      `/api/sheets/history?spreadsheetId=${encodeURIComponent(spreadsheetId)}&view=ids`,
    );
    const data = (await response.json().catch(() => ({}))) as { quotes?: { docId: string }[] };
    if (!response.ok) return null;
    const ids = (data.quotes ?? []).map((row) => row.docId).filter(Boolean);
    presenceCache.set(spreadsheetId, { at: Date.now(), ids });
    return new Set(ids);
  });
}