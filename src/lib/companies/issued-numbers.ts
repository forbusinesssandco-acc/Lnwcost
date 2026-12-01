import {
  listIssuedPos,
  listIssuedQuotes,
  type CompanyRecord,
} from "@/lib/companies/store";
import {
  formatDocNumberFromRule,
  nextDocSequenceFromRule,
  withDefaultDocNumberRules,
} from "@/lib/po/doc-number-rules";
import { issuedNumbersForDocSequence } from "@/lib/po/number";
import type { IssuedDocKind } from "@/lib/po/sales-doc-mode";

type IssuedDocRow = { number: string; kind?: string; salesDocId?: string; companyId?: string };

async function sheetIssuedNumbers(
  spreadsheetId: string,
  companyId: string,
  kind: IssuedDocKind,
): Promise<string[]> {
  const response = await fetch(`/api/sheets/issued-docs?spreadsheetId=${encodeURIComponent(spreadsheetId)}`);
  if (!response.ok) return [];
  const payload = (await response.json().catch(() => null)) as { documents?: IssuedDocRow[] } | null;
  const documents = payload?.documents ?? [];
  const prefix = `${companyId}:`;
  return documents
    .filter((row) => row.kind === kind && row.salesDocId?.startsWith(prefix))
    .map((row) => row.number.trim())
    .filter(Boolean);
}

export async function collectIssuedNumbersForKind(
  companyId: string,
  kind: IssuedDocKind,
  options?: { spreadsheetId?: string },
): Promise<string[]> {
  const local =
    kind === "po"
      ? (await listIssuedPos(companyId)).map((row) => ({ number: row.number, driveFileId: row.driveFileId }))
      : (await listIssuedQuotes(companyId))
          .filter((row) => (row.kind ?? "pqt") === kind)
          .map((row) => ({ number: row.number, driveFileId: row.driveFileId }));

  const numbers = issuedNumbersForDocSequence(local);
  if (options?.spreadsheetId?.trim()) {
    const fromSheet = await sheetIssuedNumbers(options.spreadsheetId, companyId, kind);
    for (const number of fromSheet) {
      if (!numbers.includes(number)) numbers.push(number);
    }
  }
  return numbers;
}

export function companyDocNumberRules(company: CompanyRecord): ReturnType<typeof withDefaultDocNumberRules> {
  return withDefaultDocNumberRules(company.docNumberRules);
}

/** เลขถัดไปตามกฎของบริษัทและชนิดเอกสาร (เส้นทางเดียวกับ po-editor) */
export function allocateCompanyDocNumber(
  company: CompanyRecord,
  kind: IssuedDocKind,
  existingNumbers: string[],
  isoDate: string,
): string {
  const rule = companyDocNumberRules(company)[kind];
  const sequence = nextDocSequenceFromRule(rule, existingNumbers, isoDate);
  return formatDocNumberFromRule(rule, isoDate, sequence);
}