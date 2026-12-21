import type { IssuedDocKind } from "@/constants/sheets";
import {
  gridsMatchIssuedKindSchema,
  issuedDocLineTabTitle,
  issuedDocTabTitle,
} from "@/lib/sheets/issued-doc-tabs";
import { batchGetRanges, quotedSheet, spreadsheetMeta } from "@/lib/sheets/google-sheets-client";

/** แท็บหัวใบ+รายการของชนิดนั้นมีคอลัมน์ครบ — ไม่ heal */
export async function spreadsheetMatchesIssuedKindSchema(
  token: string,
  spreadsheetId: string,
  kind: IssuedDocKind,
): Promise<boolean> {
  const docTitle = issuedDocTabTitle(kind);
  const lineTitle = issuedDocLineTabTitle(kind);
  if (!docTitle || !lineTitle) return false;
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const titles = new Set(meta.sheets.map((sheet) => sheet.title));
  if (!titles.has(docTitle) || !titles.has(lineTitle)) return false;
  const grids = await batchGetRanges(token, spreadsheetId, [
    `${quotedSheet(docTitle)}!1:1`,
    `${quotedSheet(lineTitle)}!1:1`,
  ]);
  return gridsMatchIssuedKindSchema(
    [
      { title: docTitle, headers: grids[0]?.[0] ?? [] },
      { title: lineTitle, headers: grids[1]?.[0] ?? [] },
    ],
    kind,
  );
}
