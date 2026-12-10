import type { IssuedDocKind } from "@/constants/sheets";

function storageKey(accountId: string, kind: IssuedDocKind): string {
  return `lnwcost:issued-sheet:${accountId}:${kind}`;
}

export function readIssuedKindSheetId(accountId: string, kind: IssuedDocKind): string | undefined {
  if (!accountId || typeof localStorage === "undefined") return undefined;
  return localStorage.getItem(storageKey(accountId, kind)) ?? undefined;
}

export function writeIssuedKindSheetId(accountId: string, kind: IssuedDocKind, spreadsheetId: string): void {
  if (!accountId || typeof localStorage === "undefined") return;
  const id = spreadsheetId.trim();
  if (!id) return;
  localStorage.setItem(storageKey(accountId, kind), id);
}
