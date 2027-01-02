/** Client-side dedupe + short TTL for sheet API reads (saves quota; pairs with server READ_CACHE_MS). */
const DEFAULT_TTL_MS = 20_000;

type CacheRow = { at: number; value: unknown };

const cache = new Map<string, CacheRow>();
const inflight = new Map<string, Promise<unknown>>();

export async function cachedClientFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs = DEFAULT_TTL_MS,
): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;
  const run = fetcher()
    .then((value) => {
      if (inflight.get(key) === run) cache.set(key, { at: Date.now(), value });
      return value;
    })
    .finally(() => {
      if (inflight.get(key) === run) inflight.delete(key);
    });
  inflight.set(key, run);
  return run as Promise<T>;
}

export function invalidateClientFetch(keyOrPrefix: string): void {
  for (const key of [...cache.keys()]) {
    if (key === keyOrPrefix || key.startsWith(`${keyOrPrefix}:`)) cache.delete(key);
  }
  for (const key of [...inflight.keys()]) {
    if (key === keyOrPrefix || key.startsWith(`${keyOrPrefix}:`)) inflight.delete(key);
  }
}

export function invalidateSpreadsheetClientCache(spreadsheetId: string): void {
  const id = spreadsheetId.trim();
  if (!id) return;
  invalidateClientFetch(`sheet:${id}`);
}

export function clearClientFetchCache(): void {
  cache.clear();
  inflight.clear();
}