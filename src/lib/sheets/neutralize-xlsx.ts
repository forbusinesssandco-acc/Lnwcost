import * as XLSX from "xlsx";

function neutralizeCell(cell: XLSX.CellObject): void {
  if (cell.f) {
    const formula = cell.f.startsWith("=") ? cell.f : `=${cell.f}`;
    cell.t = "s";
    cell.v = `'${formula}`;
    delete cell.f;
    delete cell.w;
    return;
  }
  if (typeof cell.v === "string" && /^[=+\-@]/.test(cell.v)) {
    cell.v = `'${cell.v}`;
    delete cell.w;
  }
}

export function neutralizeXlsxFormulas(bytes: Uint8Array): Uint8Array {
  const book = XLSX.read(bytes, { type: "array" });
  for (const name of book.SheetNames) {
    const sheet = book.Sheets[name];
    if (!sheet) continue;
    for (const key of Object.keys(sheet)) {
      if (key.startsWith("!")) continue;
      const cell = sheet[key] as XLSX.CellObject | undefined;
      if (cell) neutralizeCell(cell);
    }
  }
  return new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" }));
}
