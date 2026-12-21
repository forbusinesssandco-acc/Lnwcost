import { getSql, isDbConfigured } from "@/lib/db/client";

export type RateLimitResult = { ok: boolean; retryAfterSeconds: number };

let schemaReady: Promise<void> | null = null;

async function ensureSchema(): Promise<void> {
  if (!isDbConfigured()) return;
  if (!schemaReady) {
    schemaReady = (async () => {
      const sql = getSql();
      if (!sql) return;
      await sql`
        CREATE TABLE IF NOT EXISTS rate_limits (
          bucket_key TEXT PRIMARY KEY,
          window_start BIGINT NOT NULL,
          count INT NOT NULL
        )
      `;
    })();
  }
  await schemaReady;
}

/** Shared extract/OCR quota. shortcut: no DATABASE_URL → caller keeps the in-memory limiter only. */
export async function checkSharedRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): Promise<RateLimitResult | null> {
  if (!isDbConfigured()) return null;
  try {
    await ensureSchema();
    const sql = getSql();
    if (!sql) return null;
    const rows = await sql`
      INSERT INTO rate_limits (bucket_key, window_start, count)
      VALUES (${key}, ${now}, 1)
      ON CONFLICT (bucket_key) DO UPDATE SET
        count = CASE
          WHEN ${now} - rate_limits.window_start >= ${windowMs} THEN 1
          ELSE rate_limits.count + 1
        END,
        window_start = CASE
          WHEN ${now} - rate_limits.window_start >= ${windowMs} THEN ${now}
          ELSE rate_limits.window_start
        END
      RETURNING count, window_start
    `;
    const row = rows[0] as { count: number; window_start: number } | undefined;
    if (!row) return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)) };
    if (row.count > limit) {
      return {
        ok: false,
        retryAfterSeconds: Math.max(1, Math.ceil((Number(row.window_start) + windowMs - now) / 1000)),
      };
    }
    return { ok: true, retryAfterSeconds: 0 };
  } catch {
    return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)) };
  }
}
