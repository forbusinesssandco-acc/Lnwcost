const MATCH_MS = 24 * 60 * 60 * 1000;
const MISS_MS = 2 * 60 * 1000;
const CHUNK = 20;

type Entry = { ok: boolean; at: number };

function storageKey(accountId: string) {
  return `lnwcost:sheet-schema:${accountId}`;
}

function readStore(accountId: string): Record<string, Entry> {
  if (typeof window === "undefined" || !accountId) return {};
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(accountId)) ?? "{}") as Record<string, Entry>;
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

function writeStore(accountId: string, store: Record<string, Entry>) {
  if (!accountId) return;
  localStorage.setItem(storageKey(accountId), JSON.stringify(store));
}

function fresh(entry: Entry | undefined, now: number): boolean {
  if (!entry) return false;
  return now - entry.at < (entry.ok ? MATCH_MS : MISS_MS);
}

/** Matches already known, and ids that still need a Google read. */
export function splitLinkedSheetSchema(accountId: string, sheetIds: string[], now = Date.now()) {
  const store = readStore(accountId);
  const matches: string[] = [];
  const pending: string[] = [];
  for (const id of sheetIds) {
    const entry = store[id];
    if (!fresh(entry, now)) pending.push(id);
    else if (entry?.ok) matches.push(id);
  }
  return { matches, pending };
}

export function dropLinkedSheetSchemaCache(accountId = ""): void {
  if (accountId) localStorage.removeItem(storageKey(accountId));
}

/** Check unknown ids in small batches and report matches as each batch returns. */
export async function fetchLinkedSheetSchemaIds(
  accountId: string,
  sheetIds: string[],
  onMatches?: (matches: string[]) => void,
): Promise<string[]> {
  const { matches, pending } = splitLinkedSheetSchema(accountId, sheetIds);
  let known = matches;
  onMatches?.(known);
  const store = readStore(accountId);
  for (let start = 0; start < pending.length; start += CHUNK) {
    const chunk = pending.slice(start, start + CHUNK);
    const response = await fetch("/api/sheets/schema", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: chunk }),
    });
    const data = (await response.json()) as { ids?: string[] };
    const found = new Set(response.ok && data.ids ? data.ids : []);
    const now = Date.now();
    for (const id of chunk) store[id] = { ok: found.has(id), at: now };
    writeStore(accountId, store);
    known = [...known, ...chunk.filter((id) => found.has(id))];
    onMatches?.(known);
  }
  return known;
}
