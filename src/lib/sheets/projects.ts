import {
  DEFAULT_PROJECT_MARKUP_PCT,
  PROJECT_COST_HEADERS,
  PROJECT_META_HEADERS,
  isProjectCostTab,
  projectMetaTabTitle,
} from "@/constants/projects";
import {
  appendTabValues,
  deleteWorkbookTabs,
  ensureWorkbookTabs,
  listWorkbookTabTitles,
  readTabValues,
  replaceTabGrid,
  writeTabHeaderRow,
} from "@/lib/sheets/google";
import { sheetDataRowOffset } from "@/lib/sheets/sheet-header-rows";
import {
  buildManualProjectCostRow,
  buildProjectCostRows,
  formatProjectPurchaseDate,
  nextProjectLineNo,
} from "@/lib/projects/expense-rows";
import type { PricingResult } from "@/lib/pricing-engine";
import type { DraftDocument } from "@/types/procurement";

export interface ProjectTabSummary {
  title: string;
  markupPct: number;
}

export interface ProjectExpenseRow {
  sheetRow: number;
  values: string[];
}

export interface ProjectDetail {
  title: string;
  markupPct: number;
  note: string;
  expenseRowCount: number;
  expenses: ProjectExpenseRow[];
  milestones: {
    milestone: string;
    milestoneDate: string;
    calendarEventId: string;
    note: string;
  }[];
}

function parseMarkupCell(value: string): number | null {
  const raw = value.replace(/,/g, "").trim().replace(/%$/, "");
  if (!raw) return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

function metaColumns(headers: string[]) {
  return {
    projectTab: headers.indexOf("project_tab"),
    markupPct: headers.indexOf("markup_pct"),
    milestone: headers.indexOf("milestone"),
    milestoneDate: headers.indexOf("milestone_date"),
    calendarEventId: headers.indexOf("calendar_event_id"),
    note: headers.indexOf("note"),
  };
}

function cellAt(row: string[], index: number): string {
  return index >= 0 ? (row[index] ?? "").trim() : "";
}

async function readMetaGrid(token: string, spreadsheetId: string, costTab: string): Promise<string[][]> {
  const metaTab = projectMetaTabTitle(costTab);
  return readTabValues(token, spreadsheetId, metaTab).catch(() => [] as string[][]);
}

async function readMarkupPct(token: string, spreadsheetId: string, costTab: string): Promise<number> {
  const values = await readMetaGrid(token, spreadsheetId, costTab);
  if (values.length < 2) return DEFAULT_PROJECT_MARKUP_PCT;
  const headers = values[0] ?? [];
  const row = values[1] ?? [];
  const { markupPct } = metaColumns(headers);
  if (markupPct < 0) return DEFAULT_PROJECT_MARKUP_PCT;
  return parseMarkupCell(cellAt(row, markupPct)) ?? DEFAULT_PROJECT_MARKUP_PCT;
}

function countExpenseRows(values: string[][]): number {
  return listExpenseRowsFromGrid(values).length;
}

function listExpenseRowsFromGrid(values: string[][]): ProjectExpenseRow[] {
  const offset = values.length > 0 ? sheetDataRowOffset(values) : 1;
  const out: ProjectExpenseRow[] = [];
  for (let index = offset; index < values.length; index += 1) {
    const row = values[index] ?? [];
    if (!(row[1] ?? "").trim()) continue;
    const padded = [...row];
    while (padded.length < PROJECT_COST_HEADERS.length) padded.push("");
    out.push({ sheetRow: index + 1, values: padded.slice(0, PROJECT_COST_HEADERS.length) });
  }
  return out;
}

function renumberExpenseGrid(values: string[][]): string[][] {
  const offset = values.length > 0 ? sheetDataRowOffset(values) : 1;
  const next = values.map((row) => [...row]);
  let no = 1;
  for (let index = offset; index < next.length; index += 1) {
    if ((next[index]?.[1] ?? "").trim() && next[index]) next[index][0] = String(no++);
  }
  return next;
}

export async function readProjectDetail(
  token: string,
  spreadsheetId: string,
  title: string,
): Promise<ProjectDetail> {
  const trimmed = title.trim();
  if (!isProjectCostTab(trimmed)) throw new Error("Project ไม่ถูกต้อง");
  const tabs = await listWorkbookTabTitles(token, spreadsheetId);
  if (!tabs.includes(trimmed)) throw new Error("ไม่พบ Project ในชีต");
  const [metaValues, costValues] = await Promise.all([
    readMetaGrid(token, spreadsheetId, trimmed),
    readTabValues(token, spreadsheetId, trimmed),
  ]);
  const headers = metaValues[0] ?? [...PROJECT_META_HEADERS];
  const columns = metaColumns(headers.length ? headers : [...PROJECT_META_HEADERS]);
  const settingsRow = metaValues[1] ?? [];
  const markupPct =
    columns.markupPct >= 0
      ? (parseMarkupCell(cellAt(settingsRow, columns.markupPct)) ?? DEFAULT_PROJECT_MARKUP_PCT)
      : DEFAULT_PROJECT_MARKUP_PCT;
  const note = cellAt(settingsRow, columns.note);
  const milestones: ProjectDetail["milestones"] = [];
  for (let index = 2; index < metaValues.length; index += 1) {
    const row = metaValues[index] ?? [];
    const milestone = cellAt(row, columns.milestone);
    const milestoneDate = cellAt(row, columns.milestoneDate);
    const milestoneNote = cellAt(row, columns.note);
    const calendarEventId = cellAt(row, columns.calendarEventId);
    if (!milestone && !milestoneDate && !milestoneNote) continue;
    milestones.push({ milestone, milestoneDate, calendarEventId, note: milestoneNote });
  }
  const expenses = listExpenseRowsFromGrid(costValues);
  return {
    title: trimmed,
    markupPct,
    note,
    expenseRowCount: expenses.length,
    expenses,
    milestones,
  };
}

export interface ManualProjectExpenseInput {
  name: string;
  quantity: string;
  unitExVat: string;
  discount?: string;
  purchaseDate: string;
  supplier: string;
  note: string;
}

export async function appendManualProjectExpense(
  token: string,
  spreadsheetId: string,
  title: string,
  input: ManualProjectExpenseInput,
): Promise<ProjectDetail> {
  const trimmed = title.trim();
  if (!isProjectCostTab(trimmed)) throw new Error("Project ไม่ถูกต้อง");
  if (!input.name.trim()) throw new Error("ใส่รายการ");
  const markupPct = await readMarkupPct(token, spreadsheetId, trimmed);
  const sheetValues = await readTabValues(token, spreadsheetId, trimmed);
  const lineNo = nextProjectLineNo(sheetValues);
  const purchaseDate =
    formatProjectPurchaseDate(input.purchaseDate) ||
    input.purchaseDate.trim() ||
    formatProjectPurchaseDate(new Date().toISOString().slice(0, 10));
  const row = buildManualProjectCostRow({
    lineNo,
    name: input.name,
    quantity: input.quantity,
    unitExVat: input.unitExVat,
    discount: input.discount,
    purchaseDate,
    supplier: input.supplier,
    note: input.note,
    markupPct,
  });
  await appendTabValues(token, spreadsheetId, trimmed, [row]);
  return readProjectDetail(token, spreadsheetId, trimmed);
}

export async function deleteProjectExpenseRow(
  token: string,
  spreadsheetId: string,
  title: string,
  sheetRow: number,
): Promise<ProjectDetail> {
  const trimmed = title.trim();
  if (!isProjectCostTab(trimmed)) throw new Error("Project ไม่ถูกต้อง");
  if (!Number.isFinite(sheetRow) || sheetRow < 2) throw new Error("แถวไม่ถูกต้อง");
  const values = await readTabValues(token, spreadsheetId, trimmed);
  const index = sheetRow - 1;
  const offset = values.length > 0 ? sheetDataRowOffset(values) : 1;
  if (index < offset || index >= values.length) throw new Error("ไม่พบแถวในชีต");
  const next = values.filter((_, rowIndex) => rowIndex !== index);
  await replaceTabGrid(token, spreadsheetId, trimmed, renumberExpenseGrid(next));
  return readProjectDetail(token, spreadsheetId, trimmed);
}

export async function saveProjectSettings(
  token: string,
  spreadsheetId: string,
  title: string,
  patch: { markupPct: number; note?: string },
): Promise<ProjectDetail> {
  const trimmed = title.trim();
  if (!isProjectCostTab(trimmed)) throw new Error("Project ไม่ถูกต้อง");
  const metaTab = projectMetaTabTitle(trimmed);
  await ensureWorkbookTabs(token, spreadsheetId, [metaTab]);
  await writeTabHeaderRow(token, spreadsheetId, metaTab, PROJECT_META_HEADERS);
  const existing = await readMetaGrid(token, spreadsheetId, trimmed);
  const headers = [...PROJECT_META_HEADERS];
  const columns = metaColumns(headers);
  const pct = Math.min(1000, Math.max(0, Math.round(patch.markupPct)));
  const settings = new Array(headers.length).fill("");
  settings[columns.projectTab] = trimmed;
  settings[columns.markupPct] = String(pct);
  if (columns.note >= 0) settings[columns.note] = patch.note?.trim() ?? "";
  const milestoneRows: string[][] = [];
  for (let index = 2; index < existing.length; index += 1) {
    const row = existing[index] ?? [];
    const milestone = cellAt(row, columns.milestone);
    const milestoneDate = cellAt(row, columns.milestoneDate);
    const milestoneNote = cellAt(row, columns.note);
    if (!milestone && !milestoneDate && !milestoneNote) continue;
    milestoneRows.push(row);
  }
  const nextGrid = [headers, settings, ...milestoneRows];
  await ensureWorkbookTabs(token, spreadsheetId, [metaTab]);
  await replaceTabGrid(token, spreadsheetId, metaTab, nextGrid);
  return readProjectDetail(token, spreadsheetId, trimmed);
}

export async function deleteProject(
  token: string,
  spreadsheetId: string,
  title: string,
): Promise<void> {
  const trimmed = title.trim();
  if (!isProjectCostTab(trimmed)) throw new Error("Project ไม่ถูกต้อง");
  await deleteWorkbookTabs(token, spreadsheetId, [trimmed, projectMetaTabTitle(trimmed)]);
}

export async function listProjectTabs(token: string, spreadsheetId: string): Promise<ProjectTabSummary[]> {
  const titles = await listWorkbookTabTitles(token, spreadsheetId);
  const costTabs = titles.filter(isProjectCostTab).sort((left, right) => left.localeCompare(right, "th"));
  const summaries: ProjectTabSummary[] = [];
  for (const title of costTabs) {
    const markupPct = await readMarkupPct(token, spreadsheetId, title);
    summaries.push({ title, markupPct });
  }
  return summaries;
}

export async function createProjectTab(
  token: string,
  spreadsheetId: string,
  title: string,
  markupPct: number,
): Promise<{ title: string; markupPct: number }> {
  const trimmed = title.trim();
  if (!trimmed) throw new Error("ใส่ชื่อ Project");
  if (!isProjectCostTab(trimmed)) throw new Error("ชื่อแท็บนี้ใช้ไม่ได้");
  const tabs = await listWorkbookTabTitles(token, spreadsheetId);
  if (tabs.includes(trimmed)) throw new Error("มี Project นี้ในชีตแล้ว");
  const metaTab = projectMetaTabTitle(trimmed);
  if (tabs.includes(metaTab)) throw new Error("มีแท็บ meta ของ Project นี้แล้ว");
  const pct = Math.min(1000, Math.max(0, Math.round(markupPct)));
  await ensureWorkbookTabs(token, spreadsheetId, [trimmed, metaTab]);
  await writeTabHeaderRow(token, spreadsheetId, trimmed, PROJECT_COST_HEADERS);
  await writeTabHeaderRow(token, spreadsheetId, metaTab, PROJECT_META_HEADERS);
  const metaRow = new Array(PROJECT_META_HEADERS.length).fill("");
  metaRow[0] = trimmed;
  metaRow[1] = String(pct);
  await appendTabValues(token, spreadsheetId, metaTab, [metaRow]);
  return { title: trimmed, markupPct: pct };
}

export async function appendDraftToProjectTab(
  token: string,
  spreadsheetId: string,
  projectTab: string,
  doc: DraftDocument,
  pricing: PricingResult,
): Promise<void> {
  const tab = projectTab.trim();
  if (!tab || !isProjectCostTab(tab)) throw new Error("Project ไม่ถูกต้อง");
  const tabs = await listWorkbookTabTitles(token, spreadsheetId);
  if (!tabs.includes(tab)) throw new Error("ไม่พบแท็บ Project ในชีต");
  const markupPct = await readMarkupPct(token, spreadsheetId, tab);
  const sheetValues = await readTabValues(token, spreadsheetId, tab);
  const startNo = nextProjectLineNo(sheetValues);
  const purchaseDate =
    formatProjectPurchaseDate(doc.docDate) ||
    formatProjectPurchaseDate(new Date().toISOString().slice(0, 10));
  const rows = buildProjectCostRows(doc, pricing, {
    startNo,
    markupPct,
    purchaseDate,
    supplier: doc.supplierName,
  });
  if (rows.length === 0) throw new Error("ไม่มีบรรทัดที่เขียนลง Project ได้");
  await appendTabValues(token, spreadsheetId, tab, rows);
}