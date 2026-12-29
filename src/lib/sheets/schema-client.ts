const MATCH_MS = 24 * 60 * 60 * 1000;
const MISS_MS = 2 * 60 * 1000;
const CHUNK = 20;

type Entry = { ok: boolean; at: number };

function storageKey(accountId: string) {
  return `lnwcost:sheet-schema:${accountId}`;
}

function schemaStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function readStore(accountId: string): Record<string, Entry> {
  const ls = schemaStorage();
  if (!ls || !accountId) return {};
  try {
    const raw = JSON.parse(ls.getItem(storageKey(accountId)) ?? "{}") as Record<string, Entry>;
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

function writeStore(accountId: string, store: Record<string, Entry>) {
  const ls = schemaStorage();
  if (!ls || !accountId) return;
  ls.setItem(storageKey(accountId), JSON.stringify(store));
}

function fresh(entry: Entry | undefined, now: number): boolean {
  if (!entry) return false;
  return now - entry.at < (entry.ok ? MATCH_MS : MISS_MS);
}

export type SplitLinkedSheetSchemaOptions = { reprobeMisses?: boolean };

/** Matches already known, and ids that still need a Google read. */
export function splitLinkedSheetSchema(
  accountId: string,
  sheetIds: string[],
  now = Date.now(),
  options?: SplitLinkedSheetSchemaOptions,
) {
  const reprobeMisses = options?.reprobeMisses ?? false;
  const store = readStore(accountId);
  const matches: string[] = [];
  const pending: string[] = [];
  for (const id of sheetIds) {
    const entry = store[id];
    if (!fresh(entry, now)) pending.push(id);
    else if (entry?.ok) matches.push(id);
    else if (reprobeMisses && entry) pending.push(id);
  }
  return { matches, pending };
}

export function linkedSheetSchemaMatches(accountId: string, sheetIds: string[]): string[] {
  return splitLinkedSheetSchema(accountId, sheetIds).matches;
}

/** Sheet may be set as main — uses in-flight UI state plus local schema cache. */
export function linkedSheetCanBeMain(
  accountId: string,
  sheetId: string,
  stateMatches: string[] | null,
): boolean {
  if (stateMatches?.includes(sheetId)) return true;
  return splitLinkedSheetSchema(accountId, [sheetId]).matches.includes(sheetId);
}

export function linkedSheetSchemaPending(accountId: string, sheetId: string): boolean {
  const { matches, pending } = splitLinkedSheetSchema(accountId, [sheetId]);
  return !matches.includes(sheetId) && pending.includes(sheetId);
}

export function dropLinkedSheetSchemaCache(accountId = ""): void {
  if (accountId) localStorage.removeItem(storageKey(accountId));
}

export function orderIdsFirst(ids: string[], prefer: string[]): string[] {
  if (prefer.length === 0) return ids;
  const first = new Set(prefer.map((id) => id.trim()).filter(Boolean));
  const head: string[] = [];
  const tail: string[] = [];
  for (const id of ids) {
    if (first.has(id)) head.push(id);
    else tail.push(id);
  }
  return [...head, ...tail];
}

const schemaInflight = new Map<string, Promise<void>>();

async function pullPendingSchemas(
  accountId: string,
  sheetIds: string[],
  pending: string[],
  onMatches?: (matches: string[]) => void,
): Promise<string[]> {
  const store = readStore(accountId);
  for (let start = 0; start < pending.length; start += CHUNK) {
    const chunk = pending.slice(start, start + CHUNK);
    const response = await fetch("/api/sheets/schema", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: chunk }),
    });
    const data = (await response.json().catch(() => ({}))) as { ids?: string[]; checked?: string[] };
    if (!response.ok) break;
    const found = new Set(data.ids ?? []);
    const checked = new Set(data.checked ?? chunk);
    const now = Date.now();
    for (const id of chunk) {
      if (!checked.has(id)) continue;
      store[id] = { ok: found.has(id), at: now };
    }
    writeStore(accountId, store);
    onMatches?.(linkedSheetSchemaMatches(accountId, sheetIds));
  }
  return linkedSheetSchemaMatches(accountId, sheetIds);
}

export type FetchLinkedSheetSchemaOptions = SplitLinkedSheetSchemaOptions;

/** Check unknown ids in small batches and report matches as each batch returns. */
export async function fetchLinkedSheetSchemaIds(
  accountId: string,
  sheetIds: string[],
  onMatches?: (matches: string[]) => void,
  preferIds: string[] = [],
  options?: FetchLinkedSheetSchemaOptions,
): Promise<string[]> {
  const pendingRun = schemaInflight.get(accountId);
  if (pendingRun) await pendingRun.catch(() => undefined);
  const ordered = orderIdsFirst(sheetIds, preferIds);
  const { matches, pending } = splitLinkedSheetSchema(accountId, ordered, Date.now(), options);
  onMatches?.(matches);
  if (pending.length === 0) return matches;
  const run = pullPendingSchemas(accountId, ordered, pending, onMatches);
  const tracked = run.then(
    () => undefined,
    () => undefined,
  );
  schemaInflight.set(accountId, tracked);
  try {
    return await run;
  } finally {
    if (schemaInflight.get(accountId) === tracked) schemaInflight.delete(accountId);
  }
}
