type SheetRow = Record<string, string>;

export type UnsyncSupplierScope = {
  settingsImport: { documents: number; lines: number };
  captured: { quotes: number; bills: number; lines: number };
  supplierRows: number;
};

function compactName(value: string | undefined): string {
  return (value ?? "").trim();
}

export function isSettingsColumnImportSource(source: string | undefined): boolean {
  return (source ?? "").trim().startsWith("import-");
}

/** Rows in the active spreadsheet that `deleteOwnedDocuments` would touch for these doc ids. */
export function buildSupplierDocUnsyncScope(
  docIds: string[],
  quotes: SheetRow[],
  lines: SheetRow[],
  suppliers: SheetRow[],
): UnsyncSupplierScope {
  const empty: UnsyncSupplierScope = {
    settingsImport: { documents: 0, lines: 0 },
    captured: { quotes: 0, bills: 0, lines: 0 },
    supplierRows: 0,
  };
  const wanted = new Set(docIds.map((id) => id.trim()).filter(Boolean));
  if (wanted.size === 0) return empty;

  const owned = quotes.filter((row) => wanted.has((row.doc_id ?? "").trim()));
  const settingsDocIds = new Set<string>();
  const capturedDocIds = new Set<string>();

  for (const row of owned) {
    const docId = (row.doc_id ?? "").trim();
    if (isSettingsColumnImportSource(row.source)) {
      empty.settingsImport.documents += 1;
      settingsDocIds.add(docId);
      continue;
    }
    capturedDocIds.add(docId);
    if ((row.doc_type ?? "").trim().toLowerCase() === "bill") empty.captured.bills += 1;
    else empty.captured.quotes += 1;
  }

  for (const row of lines) {
    const docId = (row.doc_id ?? "").trim();
    if (settingsDocIds.has(docId)) empty.settingsImport.lines += 1;
    else if (capturedDocIds.has(docId)) empty.captured.lines += 1;
  }

  const supplierIds = new Set<string>();
  const supplierNames = new Set<string>();
  for (const row of owned) {
    const id = compactName(row.supplier_id);
    const name = compactName(row.supplier_name);
    if (id) supplierIds.add(id);
    if (name) supplierNames.add(name);
  }
  const remaining = quotes.filter((row) => !wanted.has((row.doc_id ?? "").trim()));
  const usedIds = new Set(remaining.map((row) => compactName(row.supplier_id)).filter(Boolean));
  const usedNames = new Set(remaining.map((row) => compactName(row.supplier_name)).filter(Boolean));
  for (const row of suppliers) {
    const id = compactName(row.supplier_id);
    const name = compactName(row.supplier_name);
    if ((id && supplierIds.has(id) && !usedIds.has(id)) || (name && supplierNames.has(name) && !usedNames.has(name))) {
      empty.supplierRows += 1;
    }
  }

  return empty;
}