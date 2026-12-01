import { createHash } from "node:crypto";
import { normalizeName } from "@/lib/fuzzy-match";

export { parseSpreadsheetId } from "@/lib/sheets/spreadsheet-id";

export function supplierIdFromName(name: string): string {
  return createHash("sha256").update(normalizeName(name)).digest("hex").slice(0, 16);
}
