import { createHash } from "node:crypto";
import { normalizeName } from "@/lib/fuzzy-match";

export function parseSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  const fromUrl = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (fromUrl?.[1] && fromUrl[1].length >= 20) return fromUrl[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

export function supplierIdFromName(name: string): string {
  return createHash("sha256").update(normalizeName(name)).digest("hex").slice(0, 16);
}
