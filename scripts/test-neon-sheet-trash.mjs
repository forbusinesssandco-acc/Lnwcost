import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { neon } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";

function loadDatabaseUrl() {
  for (const file of [".env.local", ".env"]) {
    const path = resolve(process.cwd(), file);
    if (!existsSync(path)) continue;
    for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
      const m = line.match(/^DATABASE_URL=(.*)$/);
      if (m) return m[1].replace(/^["']|["']$/g, "").trim();
    }
  }
  return process.env.DATABASE_URL?.trim() ?? "";
}

const url = loadDatabaseUrl();
if (!url) {
  console.error("FAIL: DATABASE_URL not found in .env.local, .env, or environment");
  process.exit(1);
}

const sql = neon(url);
const testSub = `neon-test-${Date.now()}`;
const testId = randomUUID();

const snapshot = {
  docIds: ["test-doc-neon"],
  tabs: {
    quotes_and_bills: [
      {
        doc_id: "test-doc-neon",
        supplier_name: "ทดสอบ Neon",
        supplier_id: "sup-test",
      },
    ],
  },
  purchaseFolderIds: [],
};

try {
  await sql`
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
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS sheet_trash_sub_deleted_idx
    ON sheet_trash (google_sub, deleted_at DESC)
  `;

  await sql`
    INSERT INTO sheet_trash (
      id, google_sub, spreadsheet_id, supplier_name, supplier_id,
      doc_ids, snapshot, drive_file_ids
    )
    VALUES (
      ${testId},
      ${testSub},
      ${"spreadsheet-test"},
      ${"ทดสอบ Neon"},
      ${"sup-test"},
      ${JSON.stringify(snapshot.docIds)}::jsonb,
      ${JSON.stringify(snapshot)}::jsonb,
      ${JSON.stringify([])}::jsonb
    )
  `;

  const rows = await sql`
    SELECT id, supplier_name, doc_ids
    FROM sheet_trash
    WHERE google_sub = ${testSub}
    LIMIT 1
  `;
  if (rows.length !== 1 || rows[0].id !== testId) {
    throw new Error("select after insert failed");
  }

  await sql`DELETE FROM sheet_trash WHERE id = ${testId}`;

  const gone = await sql`SELECT id FROM sheet_trash WHERE id = ${testId}`;
  if (gone.length !== 0) {
    throw new Error("delete failed");
  }

  console.log("OK: Neon sheet_trash schema + insert/list/delete");
} catch (error) {
  console.error("FAIL:", error instanceof Error ? error.message : error);
  process.exit(1);
}