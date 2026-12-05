-- Lnwcost user prefs (OAuth tokens stay in the session cookie).
CREATE TABLE IF NOT EXISTS users (
  google_sub TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  spreadsheet_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS users_updated_at_idx ON users (updated_at);

ALTER TABLE users ADD COLUMN IF NOT EXISTS banned_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS activity (
  id BIGSERIAL PRIMARY KEY,
  google_sub TEXT NOT NULL,
  email TEXT NOT NULL,
  kind TEXT NOT NULL,
  route TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS activity_sub_idx ON activity (google_sub, created_at DESC);

CREATE TABLE IF NOT EXISTS sheet_trash (
  id TEXT PRIMARY KEY,
  google_sub TEXT NOT NULL,
  spreadsheet_id TEXT NOT NULL,
  supplier_name TEXT NOT NULL DEFAULT '',
  supplier_id TEXT NOT NULL DEFAULT '',
  doc_ids JSONB NOT NULL,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  snapshot JSONB NOT NULL,
  drive_file_ids JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE INDEX IF NOT EXISTS sheet_trash_sub_deleted_idx ON sheet_trash (google_sub, deleted_at DESC);