import { randomUUID } from "crypto";
import { ISSUED_DOC_KINDS, TAB_NAMES } from "@/constants/sheets";
import { getSql, isDbConfigured } from "@/lib/db/client";
import { issuedDocTabTitle } from "@/lib/sheets/issued-doc-tabs";
import type { SheetDeleteSnapshot } from "@/lib/sheets/mutate";

export const SHEET_TRASH_RETENTION_DAYS = 30;

export type SheetTrashRecord = {
  id: string;
  accountId: string;
  spreadsheetId: string;
  supplierName: string;
  supplierId: string;
  docIds: string[];
  deletedAt: string;
  snapshot: SheetDeleteSnapshot;
  driveFileIds: string[];
};

let schemaReady: Promise<void> | null = null;

async function ensureSchema(): Promise<void> {
  if (!isDbConfigured()) return;
  if (!schemaReady) {
    schemaReady = (async () => {
      const sql = getSql();
      if (!sql) return;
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
    })();
  }
  await schemaReady;
}

function supplierFromSnapshot(snapshot: SheetDeleteSnapshot): { supplierName: string; supplierId: string } {
  const quote = snapshot.tabs[TAB_NAMES.quotes]?.[0];
  if (quote) {
    return {
      supplierName: (quote.supplier_name ?? "").trim(),
      supplierId: (quote.supplier_id ?? "").trim(),
    };
  }
  for (const kind of ISSUED_DOC_KINDS) {
    const tab = issuedDocTabTitle(kind);
    const row = tab ? snapshot.tabs[tab]?.[0] : undefined;
    if (!row) continue;
    return {
      supplierName: (row.counterparty_name ?? "").trim(),
      supplierId: (row.counterparty_id ?? "").trim(),
    };
  }
  const purchase = snapshot.tabs[TAB_NAMES.purchases]?.[0];
  return {
    supplierName: (purchase?.supplier_name ?? "").trim(),
    supplierId: (purchase?.supplier_id ?? "").trim(),
  };
}

type DbRow = {
  id: string;
  google_sub: string;
  spreadsheet_id: string;
  supplier_name: string;
  supplier_id: string;
  doc_ids: string[];
  deleted_at: string;
  snapshot: SheetDeleteSnapshot;
  drive_file_ids: string[];
};

function mapRow(row: DbRow): SheetTrashRecord {
  return {
    id: row.id,
    accountId: row.google_sub,
    spreadsheetId: row.spreadsheet_id,
    supplierName: row.supplier_name,
    supplierId: row.supplier_id,
    docIds: Array.isArray(row.doc_ids) ? row.doc_ids : [],
    deletedAt: row.deleted_at,
    snapshot: row.snapshot,
    driveFileIds: row.drive_file_ids ?? [],
  };
}

export function sheetTrashServerEnabled(): boolean {
  return isDbConfigured();
}

export async function purgeExpiredSheetTrash(googleSub: string): Promise<void> {
  if (!isDbConfigured()) return;
  await ensureSchema();
  const sql = getSql();
  if (!sql) return;
  await sql`
    DELETE FROM sheet_trash
    WHERE google_sub = ${googleSub}
      AND deleted_at < NOW() - (${SHEET_TRASH_RETENTION_DAYS} * INTERVAL '1 day')
  `;
}

export async function insertSheetTrashEntry({
  googleSub,
  spreadsheetId,
  snapshot,
  driveFileIds,
}: {
  googleSub: string;
  spreadsheetId: string;
  snapshot: SheetDeleteSnapshot;
  driveFileIds: string[];
}): Promise<string | null> {
  if (!isDbConfigured()) return null;
  await ensureSchema();
  const sql = getSql();
  if (!sql) return null;
  const id = randomUUID();
  const { supplierName, supplierId } = supplierFromSnapshot(snapshot);
  await sql`
    INSERT INTO sheet_trash (
      id, google_sub, spreadsheet_id, supplier_name, supplier_id,
      doc_ids, snapshot, drive_file_ids
    )
    VALUES (
      ${id},
      ${googleSub},
      ${spreadsheetId},
      ${supplierName},
      ${supplierId},
      ${JSON.stringify(snapshot.docIds)}::jsonb,
      ${JSON.stringify(snapshot)}::jsonb,
      ${JSON.stringify(driveFileIds)}::jsonb
    )
  `;
  return id;
}

export async function listSheetTrashFromServer(googleSub: string): Promise<SheetTrashRecord[]> {
  if (!isDbConfigured()) return [];
  await ensureSchema();
  await purgeExpiredSheetTrash(googleSub);
  const sql = getSql();
  if (!sql) return [];
  const rows = await sql`
    SELECT id, google_sub, spreadsheet_id, supplier_name, supplier_id,
           doc_ids, deleted_at, snapshot, drive_file_ids
    FROM sheet_trash
    WHERE google_sub = ${googleSub}
      AND deleted_at >= NOW() - (${SHEET_TRASH_RETENTION_DAYS} * INTERVAL '1 day')
    ORDER BY deleted_at DESC
  `;
  return (rows as DbRow[]).map(mapRow);
}

export async function deleteSheetTrashFromServer(googleSub: string, id: string): Promise<boolean> {
  if (!isDbConfigured()) return false;
  await ensureSchema();
  const sql = getSql();
  if (!sql) return false;
  const rows = await sql`
    DELETE FROM sheet_trash
    WHERE id = ${id} AND google_sub = ${googleSub}
    RETURNING id
  `;
  return rows.length > 0;
}

export async function getSheetTrashEntry(googleSub: string, id: string): Promise<SheetTrashRecord | null> {
  if (!isDbConfigured()) return null;
  await ensureSchema();
  const sql = getSql();
  if (!sql) return null;
  const rows = await sql`
    SELECT id, google_sub, spreadsheet_id, supplier_name, supplier_id,
           doc_ids, deleted_at, snapshot, drive_file_ids
    FROM sheet_trash
    WHERE id = ${id} AND google_sub = ${googleSub}
      AND deleted_at >= NOW() - (${SHEET_TRASH_RETENTION_DAYS} * INTERVAL '1 day')
    LIMIT 1
  `;
  const row = rows[0] as DbRow | undefined;
  return row ? mapRow(row) : null;
}