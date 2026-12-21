import { ISSUED_DOC_KINDS, TAB_NAMES, type IssuedDocKind } from "@/constants/sheets";
import type { SheetTrashRecord } from "@/lib/db/sheet-trash";
import { TRASH_STORE, openAppDb } from "@/lib/offline/db";
import { capturedDocTypeLabel } from "@/lib/notice-copy";
import { issuedDocKindLabel } from "@/lib/po/issued-doc-labels";
import {
  allIssuedSyncTabTitles,
  allRetiredBlankDocTabTitles,
  issuedDocTabTitle,
  RETIRED_ISSUED_ENGLISH_DOC_TAB,
  RETIRED_THAI_ISSUED_DOC_TAB,
} from "@/lib/sheets/issued-doc-tabs";
import type { SheetDeleteSnapshot } from "@/lib/sheets/mutate";

export type { SheetTrashRecord } from "@/lib/db/sheet-trash";
export { SHEET_TRASH_RETENTION_DAYS } from "@/lib/db/sheet-trash";

export const SHEET_TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isServerTrashId(id: string): boolean {
  return UUID_RE.test(id);
}

function openDb(): Promise<IDBDatabase> {
  return openAppDb();
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function supplierLabelFromSnapshot(snapshot: SheetDeleteSnapshot): { supplierName: string; supplierId: string } {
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

const ISSUED_TRASH_TAB_TITLES = new Set([
  ...allIssuedSyncTabTitles(),
  ...allRetiredBlankDocTabTitles(),
]);

/** ยกเลิกบันทึกชีตจากหน้าหลัก = ฐานข้อมูลรวม; เอกสาร = แถบเอกสารที่ออกเอง (PO/PQT ฯลฯ) ใน snapshot */
export function sheetTrashRecordKindLabel(record: Pick<SheetTrashRecord, "snapshot">): "เอกสาร" | "ฐานข้อมูลรวม" {
  const tabs = record.snapshot?.tabs ?? {};
  for (const title of ISSUED_TRASH_TAB_TITLES) {
    if ((tabs[title]?.length ?? 0) > 0) return "เอกสาร";
  }
  return "ฐานข้อมูลรวม";
}

function issuedDocTabCandidates(kind: IssuedDocKind): string[] {
  return [
    issuedDocTabTitle(kind),
    RETIRED_THAI_ISSUED_DOC_TAB[kind],
    RETIRED_ISSUED_ENGLISH_DOC_TAB[kind],
  ].filter((title): title is string => Boolean(title));
}

function capturedDocKindPhrase(quoteRows: Record<string, string>[]): string {
  const types = new Set<"quote" | "bill">();
  for (const row of quoteRows) {
    types.add(row.doc_type === "bill" ? "bill" : "quote");
  }
  if (types.size > 1) return `ใบเสนอราคาและ${capturedDocTypeLabel("bill")}`;
  if (types.has("bill")) return capturedDocTypeLabel("bill");
  return capturedDocTypeLabel("quote");
}

const SHEET_DATA_LABEL = "ข้อมูลในชีต";

function sheetDataDetailParts({
  what,
  docNumber,
  itemCount,
  itemUnit,
}: {
  what: string;
  docNumber?: string;
  itemCount?: number;
  itemUnit?: string;
}): string {
  const parts = [SHEET_DATA_LABEL, what];
  if (itemCount != null && itemCount > 1 && itemUnit) parts.push(`${itemCount} ${itemUnit}`);
  if (docNumber) parts.push(`เลขที่ ${docNumber}`);
  return parts.join(" · ");
}

function joinTrashDetailSegments(sheetPart: string | null, driveCount: number): string {
  const segments = [sheetPart, driveCount > 0 ? `เอกสาร · ${driveCount} ไฟล์` : null].filter(
    (part): part is string => Boolean(part),
  );
  return segments.join(" · ") || SHEET_DATA_LABEL;
}

/** บรรทัดรองในรายการถังขยะ — ข้อมูลในชีต และ/หรือ เอกสาร (ไฟล์) */
export function sheetTrashRecordDetailSummary(
  record: Pick<SheetTrashRecord, "snapshot" | "driveFileIds">,
): string {
  const tabs = record.snapshot?.tabs ?? {};
  const driveCount = (record.driveFileIds ?? []).filter(Boolean).length;

  for (const kind of ISSUED_DOC_KINDS) {
    for (const title of issuedDocTabCandidates(kind)) {
      const rows = tabs[title];
      if (!rows?.length) continue;
      const docNumber = (rows[0]?.doc_number ?? "").trim();
      return joinTrashDetailSegments(
        sheetDataDetailParts({
          what: issuedDocKindLabel(kind),
          docNumber: docNumber || undefined,
        }),
        driveCount,
      );
    }
  }

  const quoteRows = tabs[TAB_NAMES.quotes] ?? [];
  if (quoteRows.length > 0) {
    const docNumber = (quoteRows[0]?.doc_number ?? "").trim();
    return joinTrashDetailSegments(
      sheetDataDetailParts({
        what: capturedDocKindPhrase(quoteRows),
        docNumber: quoteRows.length === 1 && docNumber ? docNumber : undefined,
        itemCount: quoteRows.length,
        itemUnit: "ใบ",
      }),
      driveCount,
    );
  }

  const supplierRows = tabs[TAB_NAMES.suppliers] ?? [];
  if (supplierRows.length > 0) {
    return joinTrashDetailSegments(
      sheetDataDetailParts({
        what: "รายชื่อซัพพลายเออร์",
        itemCount: supplierRows.length,
        itemUnit: "รายการ",
      }),
      driveCount,
    );
  }

  return joinTrashDetailSegments(null, driveCount);
}

export async function putSheetTrash(record: SheetTrashRecord): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(TRASH_STORE, "readwrite");
  tx.objectStore(TRASH_STORE).put(record);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteSheetTrash(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(TRASH_STORE, "readwrite");
  tx.objectStore(TRASH_STORE).delete(id);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listSheetTrashLocal(accountId: string): Promise<SheetTrashRecord[]> {
  const db = await openDb();
  const all = (await requestToPromise(
    db.transaction(TRASH_STORE).objectStore(TRASH_STORE).index("accountId").getAll(accountId),
  )) as SheetTrashRecord[];
  const cutoff = Date.now() - SHEET_TRASH_RETENTION_MS;
  const kept: SheetTrashRecord[] = [];
  for (const row of all) {
    if (Date.parse(row.deletedAt) < cutoff) {
      await deleteSheetTrash(row.id);
      continue;
    }
    kept.push(row);
  }
  kept.sort((a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt));
  return kept;
}

export async function listSheetTrashForAccount(accountId: string): Promise<{
  items: SheetTrashRecord[];
  server: boolean;
}> {
  const response = await fetch("/api/sheets/trash");
  const data = (await response.json().catch(() => ({}))) as {
    server?: boolean;
    items?: SheetTrashRecord[];
    error?: string;
  };
  if (response.ok && data.server && Array.isArray(data.items)) {
    return { items: data.items, server: true };
  }
  return { items: await listSheetTrashLocal(accountId), server: false };
}

export type PurgeSheetTrashResult = { ok: true } | { ok: false; message: string };

/** ลบ snapshot กู้คืน — บนเซิร์ฟเวอร์ (ถ้ามี UUID) แล้วค่อยลบ IndexedDB */
export async function purgeSheetTrashRecord(record: SheetTrashRecord): Promise<PurgeSheetTrashResult> {
  const onServer = isServerTrashId(record.id);
  if (onServer) {
    const response = await fetch(`/api/sheets/trash?id=${encodeURIComponent(record.id)}`, {
      method: "DELETE",
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      return { ok: false, message: data.error ?? "ลบถังขยะไม่สำเร็จ" };
    }
  }
  try {
    await deleteSheetTrash(record.id);
  } catch {
    if (!onServer) return { ok: false, message: "ลบจากเครื่องไม่สำเร็จ" };
  }
  return { ok: true };
}

export function newSheetTrashId(accountId: string, docIds: string[]): string {
  return `${accountId}:${docIds.slice().sort().join(",")}:${Date.now()}`;
}

export async function saveTrashFromDelete({
  accountId,
  spreadsheetId,
  snapshot,
  driveFileIds,
}: {
  accountId: string;
  spreadsheetId: string;
  snapshot: SheetDeleteSnapshot;
  driveFileIds: string[];
}): Promise<void> {
  const { supplierName, supplierId } = supplierLabelFromSnapshot(snapshot);
  await putSheetTrash({
    id: newSheetTrashId(accountId, snapshot.docIds),
    accountId,
    spreadsheetId,
    supplierName,
    supplierId,
    docIds: snapshot.docIds,
    deletedAt: new Date().toISOString(),
    snapshot,
    driveFileIds,
  });
}