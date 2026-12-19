import type { IssuedDocKind } from "@/constants/sheets";
import { readLinkedSheets } from "@/lib/linked-sheets";
import {
  readKindSpreadsheetSchemaKnownSkip,
  recordKindSpreadsheetSchemaChecks,
} from "@/lib/sheets/kind-spreadsheet-schema-cache";
import { readIssuedKindSheetId } from "@/lib/sheets/issued-kind-sheet-id";

export type KindSpreadsheetPick = { id: string; title: string };

export function resolveDefaultKindSpreadsheetPick(
  picks: readonly KindSpreadsheetPick[],
  accountId: string,
  kind: IssuedDocKind,
): string {
  const remembered = readIssuedKindSheetId(accountId, kind)?.trim();
  if (remembered && picks.some((row) => row.id === remembered)) return remembered;
  return picks[0]?.id ?? "";
}

export async function fetchKindSpreadsheetPicks(
  accountId: string,
  kind: IssuedDocKind,
  excludeSpreadsheetId: string,
): Promise<KindSpreadsheetPick[]> {
  const exclude = excludeSpreadsheetId.trim();
  const hintIds = readLinkedSheets(accountId)
    .map((row) => row.id.trim())
    .filter(Boolean);
  const { known, skip } = readKindSpreadsheetSchemaKnownSkip(accountId, kind);
  const params = new URLSearchParams({ kind });
  if (exclude) params.set("exclude", exclude);
  if (hintIds.length > 0) params.set("hints", hintIds.join(","));
  if (known.length > 0) params.set("known", known.join(","));
  if (skip.length > 0) params.set("skip", skip.join(","));
  const response = await fetch(`/api/sheets/kind-spreadsheet-picks?${params.toString()}`);
  const data = (await response.json().catch(() => ({}))) as {
    picks?: KindSpreadsheetPick[];
    checks?: Array<{ id: string; ok: boolean }>;
    error?: string;
  };
  if (!response.ok) return [];
  if (data.checks?.length) recordKindSpreadsheetSchemaChecks(accountId, kind, data.checks);
  return data.picks ?? [];
}