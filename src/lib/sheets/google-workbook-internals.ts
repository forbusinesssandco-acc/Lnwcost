/** Issued-sales seam — client + workbook core, not the full google module. */
export { SheetsError, batchRead, spreadsheetFileLive } from "@/lib/sheets/google-sheets-client";

export {
  ISSUED_SALES_SYNC_TABS,
  PURCHASE_TABS,
  createIssuedKindSpreadsheet,
  ensureKindTabs,
  findKindSpreadsheet,
  listMarkedKindSpreadsheets,
  flushGrids,
  prepareKindWorkbookUnlocked,
  prepareWorkbook,
  stampKindSpreadsheet,
  tableRows,
  writeIssuedKindRows,
} from "@/lib/sheets/google-workbook-core";