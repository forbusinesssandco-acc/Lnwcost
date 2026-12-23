import {
  CONTACT_HEADERS,
  ISSUED_DOC_KINDS,
  TAB_NAMES,
} from "@/constants/sheets";
import { parseCompanySheetNote } from "@/lib/companies/sheet-row";
import { HQ_BRANCH, HQ_BRANCH_CODE, padBranchCode } from "@/lib/party-branch";
import { issuedDocTabTitle } from "@/lib/sheets/issued-doc-tabs";
import { partyIdFromNameAndBranch } from "@/lib/sheets/ids";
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

function ensureContact(
  contacts: TabGrid,
  partyKind: string,
  partyId: string,
  name: string,
  now: string,
): void {
  const trimmed = name.trim();
  if (!partyId || !trimmed) return;
  const id = contactId(partyKind, partyId, trimmed);
  const exists = contacts.rows.some((row) => (rowObject(contacts.headers, row).contact_id ?? "") === id);
  if (exists) return;
  contacts.rows.push(
    cellsFor(contacts.headers, {
      contact_id: id,
      party_kind: partyKind,
      party_id: partyId,
      contact_name: trimmed,
      created_at: now,
    }),
  );
}

function rewriteIdColumn(grid: TabGrid | undefined, column: string, idMap: Map<string, string>): void {
  if (!grid) return;
  const index = grid.headers.indexOf(column);
  if (index < 0) return;
  for (const row of grid.rows) {
    const current = (row[index] ?? "").trim();
    const next = idMap.get(current);
    if (next) row[index] = next;
  }
}

/** ย้ายสาขาออกจาก note, เติมรหัสคู่ค้าตามชื่อ+สาขา, ย้ายผู้ติดต่อไปแท็บ contacts */
export function migratePartyBranchGrids(grids: Record<string, TabGrid>, now = new Date().toISOString()): boolean {
  let changed = false;
  const contacts = grids[TAB_NAMES.contacts] ?? { headers: [...CONTACT_HEADERS], rows: [] };
  grids[TAB_NAMES.contacts] = contacts;
  if (contacts.headers.length === 0) contacts.headers = [...CONTACT_HEADERS];

  const companies = grids[TAB_NAMES.companies];
  if (companies) {
    for (const row of companies.rows) {
      const record = rowObject(companies.headers, row);
      const fromNote = parseCompanySheetNote(record.note ?? "");
      if (!(record.branch ?? "").trim() && fromNote.branch) {
        record.branch = fromNote.branch;
        if (fromNote.branch === HQ_BRANCH && !(record.branch_code ?? "").trim()) {
          record.branch_code = HQ_BRANCH_CODE;
        }
        changed = true;
      }
      if (fromNote.buyerName) {
        ensureContact(contacts, "company", record.company_id ?? "", fromNote.buyerName, now);
        changed = true;
      }
      if (fromNote.branch || fromNote.buyerName) {
        record.note = "";
        changed = true;
      }
      const next = cellsFor(companies.headers, record);
      if (next.join("\u0001") !== row.join("\u0001")) {
        row.splice(0, row.length, ...next);
        changed = true;
      }
    }
  }

  const rewritePartyTab = (
    tab: string,
    idKey: string,
    nameKey: string,
  ): Map<string, string> => {
    const grid = grids[tab];
    const idMap = new Map<string, string>();
    if (!grid) return idMap;
    for (const row of grid.rows) {
      const record = rowObject(grid.headers, row);
      const oldId = (record[idKey] ?? "").trim();
      const name = (record[nameKey] ?? "").trim();
      if (!oldId || !name) continue;
      const nextId = partyIdFromNameAndBranch(name, record.branch ?? "", record.branch_code ?? "");
      if (nextId !== oldId) {
        idMap.set(oldId, nextId);
        record[idKey] = nextId;
        const next = cellsFor(grid.headers, record);
        row.splice(0, row.length, ...next);
        changed = true;
      }
    }
    return idMap;
  };

  const supplierIds = rewritePartyTab(TAB_NAMES.suppliers, "supplier_id", "supplier_name");
  const customerIds = rewritePartyTab(TAB_NAMES.customers, "customer_id", "customer_name");

  if (supplierIds.size > 0) {
    rewriteIdColumn(grids[TAB_NAMES.quotes], "supplier_id", supplierIds);
    rewriteIdColumn(grids[TAB_NAMES.lines], "supplier_id", supplierIds);
    rewriteIdColumn(grids[TAB_NAMES.history], "supplier_id", supplierIds);
    rewriteIdColumn(grids[TAB_NAMES.purchases], "supplier_id", supplierIds);
    changed = true;
  }

  for (const kind of ISSUED_DOC_KINDS) {
    const title = issuedDocTabTitle(kind);
    if (!title) continue;
    const map = kind === "po" ? supplierIds : customerIds;
    if (map.size > 0) rewriteIdColumn(grids[title], "counterparty_id", map);
  }

  for (const row of contacts.rows) {
    const record = rowObject(contacts.headers, row);
    const map = record.party_kind === "customer" ? customerIds : record.party_kind === "supplier" ? supplierIds : null;
    const nextId = map?.get(record.party_id ?? "");
    if (nextId) {
      record.party_id = nextId;
      record.contact_id = contactId(record.party_kind ?? "", nextId, record.contact_name ?? "");
      const next = cellsFor(contacts.headers, record);
      row.splice(0, row.length, ...next);
      changed = true;
    }
  }

  void padBranchCode;
  return changed;
}

export function upsertPartyContact(
  grids: Record<string, TabGrid>,
  partyKind: string,
  partyId: string,
  name: string,
  now = new Date().toISOString(),
): void {
  const contacts = grids[TAB_NAMES.contacts] ?? { headers: [...CONTACT_HEADERS], rows: [] };
  grids[TAB_NAMES.contacts] = contacts;
  if (contacts.headers.length === 0) contacts.headers = [...CONTACT_HEADERS];
  ensureContact(contacts, partyKind, partyId, name, now);
}
