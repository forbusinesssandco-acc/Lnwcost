import { CONTACT_HEADERS, ISSUED_DOC_KINDS, TAB_NAMES } from "@/constants/sheets";
import { issuedDocTabTitle } from "@/lib/sheets/issued-doc-tabs";
import type { TabGrid } from "@/lib/sheets/mutate";

function rowObject(headers: string[], row: string[]): Record<string, string> {
  return Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""]));
}

function cellsFor(headers: string[], record: Record<string, string>): string[] {
  return headers.map((header) => record[header] ?? "");
}

function contactId(partyKind: string, partyId: string, name: string): string {
  return `${partyKind}:${partyId}:${name.trim().toLowerCase()}`;
}

function rewriteIdColumn(grid: TabGrid | undefined, column: string, idMap: Map<string, string>): void {
  if (!grid || idMap.size === 0) return;
  const index = grid.headers.indexOf(column);
  if (index < 0) return;
  for (const row of grid.rows) {
    const current = (row[index] ?? "").trim();
    const next = idMap.get(current);
    if (next) row[index] = next;
  }
}

/** อัปเดต supplier_id / customer_id ทุกแท็บที่อ้างอิงหลังรวมแถวคู่ค้า */
export function rewritePartyIdReferences(
  grids: Record<string, TabGrid>,
  supplierIds: Map<string, string>,
  customerIds: Map<string, string>,
): void {
  if (supplierIds.size > 0) {
    rewriteIdColumn(grids[TAB_NAMES.quotes], "supplier_id", supplierIds);
    rewriteIdColumn(grids[TAB_NAMES.lines], "supplier_id", supplierIds);
    rewriteIdColumn(grids[TAB_NAMES.history], "supplier_id", supplierIds);
    rewriteIdColumn(grids[TAB_NAMES.purchases], "supplier_id", supplierIds);
  }

  for (const kind of ISSUED_DOC_KINDS) {
    const title = issuedDocTabTitle(kind);
    if (!title) continue;
    const map = kind === "po" ? supplierIds : customerIds;
    rewriteIdColumn(grids[title], "counterparty_id", map);
  }

  const contacts = grids[TAB_NAMES.contacts];
  if (!contacts?.headers.length || (supplierIds.size === 0 && customerIds.size === 0)) return;
  for (const row of contacts.rows) {
    const record = rowObject(contacts.headers, row);
    const map =
      record.party_kind === "customer" ? customerIds : record.party_kind === "supplier" ? supplierIds : null;
    const nextId = map?.get(record.party_id ?? "");
    if (!nextId) continue;
    record.party_id = nextId;
    record.contact_id = contactId(record.party_kind ?? "", nextId, record.contact_name ?? "");
    const next = cellsFor(contacts.headers, record);
    row.splice(0, row.length, ...next);
  }
}

export function ensureContactsGrid(grids: Record<string, TabGrid>): void {
  const contacts = grids[TAB_NAMES.contacts] ?? { headers: [...CONTACT_HEADERS], rows: [] };
  grids[TAB_NAMES.contacts] = contacts;
  if (contacts.headers.length === 0) contacts.headers = [...CONTACT_HEADERS];
}