import { getSql, isDbConfigured } from "@/lib/db/client";

export interface UserRow {
  googleSub: string;
  email: string;
  name: string;
  spreadsheetId: string | null;
}

let schemaReady: Promise<void> | null = null;

async function ensureSchema(): Promise<void> {
  if (!isDbConfigured()) return;
  if (!schemaReady) {
    schemaReady = (async () => {
      const sql = getSql();
      if (!sql) return;
      await sql`
        CREATE TABLE IF NOT EXISTS users (
          google_sub TEXT PRIMARY KEY,
          email TEXT NOT NULL,
          name TEXT NOT NULL,
          spreadsheet_id TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS users_updated_at_idx ON users (updated_at)
      `;
    })();
  }
  await schemaReady;
}

type UserDbRow = {
  google_sub: string;
  email: string;
  name: string;
  spreadsheet_id: string | null;
};

function mapRow(row: UserDbRow): UserRow {
  return {
    googleSub: row.google_sub,
    email: row.email,
    name: row.name,
    spreadsheetId: row.spreadsheet_id,
  };
}

export async function upsertUserFromOAuth(profile: {
  sub: string;
  email: string;
  name: string;
}): Promise<UserRow | null> {
  if (!isDbConfigured()) return null;
  await ensureSchema();
  const sql = getSql();
  if (!sql) return null;
  const rows = await sql`
    INSERT INTO users (google_sub, email, name)
    VALUES (${profile.sub}, ${profile.email}, ${profile.name})
    ON CONFLICT (google_sub) DO UPDATE SET
      email = EXCLUDED.email,
      name = EXCLUDED.name,
      updated_at = NOW()
  RETURNING google_sub, email, name, spreadsheet_id
  `;
  const row = rows[0] as UserDbRow | undefined;
  if (!row) return null;
  return mapRow(row);
}

export async function getUserByGoogleSub(googleSub: string): Promise<UserRow | null> {
  if (!isDbConfigured()) return null;
  await ensureSchema();
  const sql = getSql();
  if (!sql) return null;
  const rows = await sql`
    SELECT google_sub, email, name, spreadsheet_id
    FROM users
    WHERE google_sub = ${googleSub}
    LIMIT 1
  `;
  const row = rows[0] as UserDbRow | undefined;
  if (!row) return null;
  return mapRow(row);
}

export async function setUserSpreadsheetId(googleSub: string, spreadsheetId: string | null): Promise<UserRow | null> {
  if (!isDbConfigured()) return null;
  await ensureSchema();
  const sql = getSql();
  if (!sql) return null;
  const rows = await sql`
    INSERT INTO users (google_sub, email, name, spreadsheet_id)
    VALUES (${googleSub}, '', '', ${spreadsheetId})
    ON CONFLICT (google_sub) DO UPDATE SET
      spreadsheet_id = EXCLUDED.spreadsheet_id,
      updated_at = NOW()
    RETURNING google_sub, email, name, spreadsheet_id
  `;
  const row = rows[0] as UserDbRow | undefined;
  return row ? mapRow(row) : null;
}