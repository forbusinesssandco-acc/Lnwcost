import { randomUUID } from "node:crypto";
import { getSql } from "@/lib/db/client";

let schemaReady: Promise<void> | null = null;

async function ensureSchema() {
  const sql = getSql();
  if (!sql) throw new Error("sheet_mutation_database_required");
  schemaReady ??= sql`
    CREATE TABLE IF NOT EXISTS sheet_mutation_locks (
      spreadsheet_id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL
    )
  `.then(() => undefined).catch((error) => { schemaReady = null; throw error; });
  await schemaReady;
  return sql;
}

export async function withSheetMutationLock<T>(spreadsheetId: string, work: () => Promise<T>): Promise<T> {
  const sql = await ensureSchema();
  const ownerId = randomUUID();
  const deadline = Date.now() + 120_000;
  for (;;) {
    const rows = await sql`
      INSERT INTO sheet_mutation_locks (spreadsheet_id, owner_id, expires_at)
      VALUES (${spreadsheetId}, ${ownerId}, NOW() + INTERVAL '5 minutes')
      ON CONFLICT (spreadsheet_id) DO UPDATE
      SET owner_id = EXCLUDED.owner_id, expires_at = EXCLUDED.expires_at
      WHERE sheet_mutation_locks.expires_at < NOW()
      RETURNING owner_id
    `;
    if (rows.length) break;
    if (Date.now() >= deadline) throw new Error("sheet_mutation_lock_timeout");
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const renew = setInterval(() => {
    void sql`UPDATE sheet_mutation_locks SET expires_at = NOW() + INTERVAL '5 minutes'
      WHERE spreadsheet_id = ${spreadsheetId} AND owner_id = ${ownerId}`.catch(() => undefined);
  }, 30_000);
  try {
    return await work();
  } finally {
    clearInterval(renew);
    await sql`DELETE FROM sheet_mutation_locks WHERE spreadsheet_id = ${spreadsheetId} AND owner_id = ${ownerId}`;
  }
}
