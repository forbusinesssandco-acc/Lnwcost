/** Stay under the Sheets per-user cap (60 requests / minute) with room for a parallel read. */
export const SHEETS_USER_BUDGET = 48;
export const SHEETS_BUDGET_WINDOW_MS = 60_000;
const MAX_RETRY_DELAY_MS = 20_000;

const chains = new Map<string, Promise<void>>();
const buckets = new Map<string, number[]>();
const holds = new Map<string, number>();

/** Pause every call for this token after Google answers 429, so retries do not pile on. */
export function holdQuota(key: string, ms: number, now = Date.now()): void {
  const until = now + Math.max(0, ms);
  holds.set(key, Math.max(holds.get(key) ?? 0, until));
}

export function retryDelayMs(
  attempt: number,
  retryAfter: string | null,
  now = Date.now(),
  random = Math.random(),
): number {
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) return Math.min(Math.round(seconds * 1000), MAX_RETRY_DELAY_MS);
    const date = Date.parse(retryAfter);
    if (Number.isFinite(date)) return Math.min(Math.max(0, date - now), MAX_RETRY_DELAY_MS);
  }
  const base = Math.min(1000 * 2 ** attempt, 16_000);
  return Math.min(base + Math.floor(random * 400), MAX_RETRY_DELAY_MS);
}

interface PaceDeps {
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}

const defaultPace: PaceDeps = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

async function acquire(key: string, deps: PaceDeps): Promise<void> {
  const bucket = buckets.get(key) ?? [];
  buckets.set(key, bucket);
  for (;;) {
    const now = deps.now();
    const until = holds.get(key) ?? 0;
    if (now < until) {
      await deps.sleep(until - now);
      continue;
    }
    const fresh = bucket.filter((stamp) => now - stamp < SHEETS_BUDGET_WINDOW_MS);
    bucket.length = 0;
    bucket.push(...fresh);
    if (bucket.length < SHEETS_USER_BUDGET) {
      bucket.push(now);
      return;
    }
    const oldest = bucket[0] ?? now;
    const wait = Math.max(50, SHEETS_BUDGET_WINDOW_MS - (now - oldest) + 20);
    await deps.sleep(wait);
  }
}

export function paceSheetsCall(key: string, deps: PaceDeps = defaultPace): Promise<void> {
  const previous = chains.get(key) ?? Promise.resolve();
  const run = previous.then(
    () => acquire(key, deps),
    () => acquire(key, deps),
  );
  chains.set(
    key,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );
  return run;
}

export function tokenKey(token: string): string {
  let hash = 2166136261;
  for (let index = 0; index < token.length; index += 1) {
    hash ^= token.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}
