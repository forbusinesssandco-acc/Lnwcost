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
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS banned_at TIMESTAMPTZ`;
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ`;
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_version TEXT`;
      await sql`
        CREATE TABLE IF NOT EXISTS activity (
          id BIGSERIAL PRIMARY KEY,
          google_sub TEXT NOT NULL,
          email TEXT NOT NULL,
          kind TEXT NOT NULL,
          route TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`CREATE INDEX IF NOT EXISTS activity_sub_idx ON activity (google_sub, created_at DESC)`;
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

export function bannedSubsFromEnv(): Set<string> {
  return new Set(
    (process.env.BANNED_GOOGLE_SUBS ?? "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );
}

export async function isUserBanned(googleSub: string): Promise<boolean> {
  if (bannedSubsFromEnv().has(googleSub)) return true;
  if (!isDbConfigured()) return false;
  try {
    await ensureSchema();
    const sql = getSql();
    if (!sql) return false;
    const rows = await sql`SELECT banned_at FROM users WHERE google_sub = ${googleSub} LIMIT 1`;
    const row = rows[0] as { banned_at: string | null } | undefined;
    return Boolean(row?.banned_at);
  } catch {
    return false;
  }
}

export async function setUserBanned(googleSub: string, banned: boolean): Promise<boolean> {
  if (!isDbConfigured()) return false;
  await ensureSchema();
  const sql = getSql();
  if (!sql) return false;
  const rows = await sql`
    UPDATE users
    SET banned_at = ${banned ? new Date().toISOString() : null}, updated_at = NOW()
    WHERE google_sub = ${googleSub}
    RETURNING google_sub
  `;
  return rows.length > 0;
}

export async function recordActivity(entry: {
  googleSub: string;
  email: string;
  kind: "login" | "ocr" | "blocked" | "terms_accept";
  route: string;
}): Promise<void> {
  console.log(JSON.stringify({ activity: entry.kind, sub: entry.googleSub, email: entry.email, route: entry.route }));
  if (!isDbConfigured()) return;
  try {
    await ensureSchema();
    const sql = getSql();
    if (!sql) return;
    await sql`
      INSERT INTO activity (google_sub, email, kind, route)
      VALUES (${entry.googleSub}, ${entry.email}, ${entry.kind}, ${entry.route})
    `;
  } catch {
    // The action still proceeds. The console line above is the fallback.
  }
}

export async function recentActivity(limit = 50): Promise<
  { googleSub: string; email: string; kind: string; route: string; createdAt: string }[]
> {
  if (!isDbConfigured()) return [];
  await ensureSchema();
  const sql = getSql();
  if (!sql) return [];
  const rows = await sql`
    SELECT google_sub, email, kind, route, created_at
    FROM activity
    ORDER BY created_at DESC
    LIMIT ${limit}
  `;
  return (rows as { google_sub: string; email: string; kind: string; route: string; created_at: string }[]).map((row) => ({
    googleSub: row.google_sub,
    email: row.email,
    kind: row.kind,
    route: row.route,
    createdAt: row.created_at,
  }));
}

export async function getUserTermsAcceptance(
  googleSub: string,
): Promise<{ version: string; acceptedAt: string } | null> {
  if (!isDbConfigured()) return null;
  await ensureSchema();
  const sql = getSql();
  if (!sql) return null;
  const rows = await sql`
    SELECT terms_version, terms_accepted_at
    FROM users
    WHERE google_sub = ${googleSub}
    LIMIT 1
  `;
  const row = rows[0] as { terms_version: string | null; terms_accepted_at: string | null } | undefined;
  if (!row?.terms_version || !row.terms_accepted_at) return null;
  return { version: row.terms_version, acceptedAt: row.terms_accepted_at };
}

export async function setUserTermsAcceptance(
  profile: { sub: string; email: string; name: string },
  version: string,
  acceptedAt: string,
): Promise<{ version: string; acceptedAt: string } | null> {
  if (!isDbConfigured()) return null;
  await ensureSchema();
  const sql = getSql();
  if (!sql) return null;
  const rows = await sql`
    INSERT INTO users (google_sub, email, name, terms_version, terms_accepted_at)
    VALUES (${profile.sub}, ${profile.email}, ${profile.name}, ${version}, ${acceptedAt})
    ON CONFLICT (google_sub) DO UPDATE SET
      email = EXCLUDED.email,
      name = EXCLUDED.name,
      terms_version = EXCLUDED.terms_version,
      terms_accepted_at = EXCLUDED.terms_accepted_at,
      updated_at = NOW()
    RETURNING terms_version, terms_accepted_at
  `;
  const row = rows[0] as { terms_version: string; terms_accepted_at: string } | undefined;
  if (!row?.terms_version || !row.terms_accepted_at) return null;
  return { version: row.terms_version, acceptedAt: row.terms_accepted_at };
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