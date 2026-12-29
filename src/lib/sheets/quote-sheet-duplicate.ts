import { TAB_NAMES } from "@/constants/sheets";
import { quoteBusinessKey } from "@/lib/quote-data-key";
import type { TabGrid } from "@/lib/sheets/mutate";
import type { SyncRecords } from "@/lib/sheets/rows";

function gridObjects(grid: TabGrid | undefined): Record<string, string>[] {
  const headers = grid?.headers ?? [];
  return (grid?.rows ?? []).map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""])));
}

/** ชีตมีใบที่ข้อมูลธุรกิจตรงแล้ว — รวม re-import ที่ได้ doc_id เดิม */
export function quoteIsAlreadyOnSheet(grids: Record<string, TabGrid>, records: SyncRecords): boolean {
  const key = quoteBusinessKey(records.quote, records.lines, records.payments ?? []);
  const quotes = gridObjects(grids[TAB_NAMES.quotes]);
  const lines = gridObjects(grids[TAB_NAMES.lines]);
  const banks = gridObjects(grids[TAB_NAMES.banks]);
  return quotes.some((quote) => {
    if (!quote.doc_id) return false;
    const docLines = lines.filter((line) => line.doc_id === quote.doc_id);
    const docBanks = banks.filter((row) => row.doc_id === quote.doc_id);
    return quoteBusinessKey(quote, docLines, docBanks) === key;
  });
}