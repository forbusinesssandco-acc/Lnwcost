const MATCH_MS = 24 * 60 * 60 * 1000;
const MISS_MS = 2 * 60 * 1000;

type Entry = { ok: boolean; at: number };

function storageKey(accountId: string, kind: string) {
  return `lnwcost:issued-kind-schema:${accountId}:${kind}`;
}

function readStore(accountId: string, kind: string): Record<string, Entry> {
  if (typeof window === "undefined" || !accountId || !kind) return {};
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(accountId, kind)) ?? "{}") as Record<string, Entry>;
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

function writeStore(accountId: string, kind: string, store: Record<string, Entry>) {
  if (!accountId || !kind) return;
  localStorage.setItem(storageKey(accountId, kind), JSON.stringify(store));
}

function fresh(entry: Entry | undefined, now: number): boolean {
  if (!entry) return false;
  return now - entry.at < (entry.ok ? MATCH_MS : MISS_MS);
}

/** รหัสที่แคชแล้วว่าตรง/ไม่ตรงสคีมา — ส่งให้ API ข้ามการอ่านหัวคอลัมน์ซ้ำ */
export function readKindSpreadsheetSchemaKnownSkip(
  accountId: string,
  kind: string,
  limit = 200,
  now = Date.now(),
): { known: string[]; skip: string[] } {
  const store = readStore(accountId, kind);
  const known: string[] = [];
  const skip: string[] = [];
  for (const [id, entry] of Object.entries(store)) {
    if (!fresh(entry, now)) continue;
    if (entry.ok) {
      if (known.length < limit) known.push(id);
    } else if (skip.length < limit) skip.push(id);
  }
  return { known, skip };
}

export function recordKindSpreadsheetSchemaChecks(
  accountId: string,
  kind: string,
  checks: Array<{ id: string; ok: boolean }>,
) {
  if (!checks.length) return;
  const store = readStore(accountId, kind);
  const now = Date.now();
  for (const row of checks) {
    const id = row.id.trim();
    if (!id) continue;
    store[id] = { ok: row.ok, at: now };
  }
  writeStore(accountId, kind, store);
}