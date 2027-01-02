import {
  DEFAULT_PROJECT_MARKUP_PCT,
  LEGACY_PROJECT_COST_HEADER_J,
  PROJECT_COST_HEADERS,
  isProjectCostTab,
  projectMetaTabTitle,
} from "@/constants/projects";
import { batchGetRanges, quotedSheet, SheetsError } from "@/lib/sheets/google-sheets-client";
import {
  appendTabValues,
  applyTabColumnNumberFormat,
  deleteWorkbookTabs,
  ensureWorkbookTabs,
  listWorkbookTabTitles,
  renameWorkbookTab,
  readTabValues,
  replaceTabGrid,
  writeTabHeaderRow,
} from "@/lib/sheets/google";

/** คอลัมน์ C–K (จำนวน … ยอดบวกเพิ่ม) */
const PROJECT_COST_MONEY_COL_START = 2;
const PROJECT_COST_MONEY_COL_END = 11;
import { sheetDataRowOffset } from "@/lib/sheets/sheet-header-rows";
import {
  buildManualProjectCostRow,
  formatProjectPurchaseDate,
  nextProjectLineNo,
} from "@/lib/projects/expense-rows";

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
  /** % บวกเพิ่มตั้งต้นของรายการใหม่ = % ของแถวล่าสุดในแท็บ */
  markupPct: number;
  expenseRowCount: number;
  expenses: ProjectExpenseRow[];
}

function parseMarkupCell(value: string): number | null {
  const raw = value.replace(/,/g, "").trim().replace(/%$/, "");
  if (!raw) return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

async function ensureProjectCostTabNumberFormat(
  token: string,
  spreadsheetId: string,
  tab: string,
): Promise<void> {
  await applyTabColumnNumberFormat(
    token,
    spreadsheetId,
    tab,
    PROJECT_COST_MONEY_COL_START,
    PROJECT_COST_MONEY_COL_END,
    "#,##0.00",
  );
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
  if (!isProjectCostTab(trimmed)) throw new Error("โปรเจกต์ไม่ถูกต้อง");
  // อ่าน values ของแท็บที่ยังไม่มี Google ตอบ 400 Unable to parse range
  const tabs = await listWorkbookTabTitles(token, spreadsheetId);
  if (!tabs.includes(trimmed)) throw new Error("ไม่พบโปรเจกต์ในชีต");
  let costValues: string[][];
  try {
    costValues = await readTabValues(token, spreadsheetId, trimmed);
  } catch (error) {
    // แท็บหายระหว่างเช็กกับอ่าน = 404 ให้หน้า pending เปิดฟอร์มว่างได้
    if (error instanceof SheetsError && error.status === 400) throw new Error("ไม่พบโปรเจกต์ในชีต");
    throw error;
  }
  // ชีตรุ่นเก่า: หัวคอลัมน์ J/K ไม่ตรงค่า — แก้เฉพาะหัวแถว ข้อมูลไม่แตะ; เขียนไม่ได้ก็ยังอ่านต่อได้
  if ((costValues[0]?.[9] ?? "").trim() === LEGACY_PROJECT_COST_HEADER_J) {
    await writeTabHeaderRow(token, spreadsheetId, trimmed, PROJECT_COST_HEADERS, true).catch(() => undefined);
  }
  const expenses = listExpenseRowsFromGrid(costValues);
  const markupPct = parseMarkupCell(expenses.at(-1)?.values[14] ?? "") ?? DEFAULT_PROJECT_MARKUP_PCT;
  return { title: trimmed, markupPct, expenseRowCount: expenses.length, expenses };
}

export interface ManualProjectExpenseInput {
  name: string;
  quantity: string;
  unitExVat: string;
  discount?: string;
  purchaseDate: string;
  supplier: string;
  note: string;
  /** ไม่ส่ง = ใช้ค่าตั้งต้นของแอป */
  markupPct?: number;
}

/** ทางเขียนแถวค่าใช้จ่ายเดียว — ห้าม append จากเอกสารจับ (ดู CONTEXT.md § Project expense). */
export async function appendManualProjectExpense(
  token: string,
  spreadsheetId: string,
  title: string,
  input: ManualProjectExpenseInput,
  expectedCount?: number,
): Promise<ProjectDetail> {
  const trimmed = title.trim();
  if (!isProjectCostTab(trimmed)) throw new Error("โปรเจกต์ไม่ถูกต้อง");
  if (!input.name.trim()) throw new Error("ใส่รายการ");
  const tabs = await listWorkbookTabTitles(token, spreadsheetId);
  if (!tabs.includes(trimmed)) throw new Error("ไม่พบโปรเจกต์ในชีต");
  const markupPct =
    input.markupPct !== undefined
      ? Math.min(999, Math.max(0, input.markupPct))
      : DEFAULT_PROJECT_MARKUP_PCT;
  const sheetValues = await readTabValues(token, spreadsheetId, trimmed, true);
  if (expectedCount !== undefined && listExpenseRowsFromGrid(sheetValues).length !== expectedCount) {
    throw new Error("จำนวนแถวในชีตเปลี่ยนไปแล้ว กรุณาโหลดหน้าใหม่และตรวจสอบรายการก่อนบันทึก");
  }
  const lineNo = nextProjectLineNo(sheetValues);
  const purchaseDate =
    formatProjectPurchaseDate(input.purchaseDate) ||
    input.purchaseDate.trim() ||
    // วันนี้ตามเวลาไทย — เซิร์ฟเวอร์เป็น UTC ช่วง 00:00–07:00 จะได้วันก่อนหน้า
    formatProjectPurchaseDate(new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" }));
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
  await ensureProjectCostTabNumberFormat(token, spreadsheetId, trimmed);
  await appendTabValues(token, spreadsheetId, trimmed, [row], "USER_ENTERED");
  return readProjectDetail(token, spreadsheetId, trimmed);
}

/** Compare the same padded columns shown when the user selected this row. */
export function expenseRowIndexToDelete(
  values: string[][], sheetRow: number, expectName?: string, expectedValues?: string[],
): number {
  if (!Number.isFinite(sheetRow) || sheetRow < 2) throw new Error("แถวไม่ถูกต้อง");
  const index = sheetRow - 1;
  const offset = values.length > 0 ? sheetDataRowOffset(values) : 1;
  if (index < offset || index >= values.length) throw new Error("ไม่พบแถวในชีต");
  if (
    (expectName !== undefined && (values[index]?.[1] ?? "").trim() !== expectName.trim()) ||
    (expectedValues && PROJECT_COST_HEADERS.some((_, col) => (values[index]?.[col] ?? "") !== expectedValues[col]))
  ) {
    throw new Error("รายการในชีตเปลี่ยนไปแล้ว โหลดหน้าใหม่แล้วลบอีกครั้ง");
  }
  return index;
}

export async function deleteProjectExpenseRow(
  token: string,
  spreadsheetId: string,
  title: string,
  sheetRow: number,
  expectName: string,
  expectedValues: string[],
): Promise<ProjectDetail> {
  const trimmed = title.trim();
  if (!isProjectCostTab(trimmed)) throw new Error("โปรเจกต์ไม่ถูกต้อง");
  const values = await readTabValues(token, spreadsheetId, trimmed, true);
  const index = expenseRowIndexToDelete(values, sheetRow, expectName, expectedValues);
  const next = values.filter((_, rowIndex) => rowIndex !== index);
  await ensureProjectCostTabNumberFormat(token, spreadsheetId, trimmed);
  await replaceTabGrid(token, spreadsheetId, trimmed, renumberExpenseGrid(next), "USER_ENTERED");
  return readProjectDetail(token, spreadsheetId, trimmed);
}

export async function renameProjectTab(
  token: string,
  spreadsheetId: string,
  title: string,
  nextTitle: string,
): Promise<{ title: string }> {
  const from = title.trim();
  const to = nextTitle.trim();
  if (!to) throw new Error("ใส่ชื่อโปรเจกต์");
  if (!isProjectCostTab(from) || !isProjectCostTab(to)) throw new Error("ชื่อโปรเจกต์สงวนหรือไม่ถูกต้อง");
  if (from === to) return { title: to };
  const tabs = await listWorkbookTabTitles(token, spreadsheetId);
  if (!tabs.includes(from)) throw new Error("ไม่พบโปรเจกต์ในชีต");
  if (tabs.includes(to)) throw new Error("มีโปรเจกต์นี้ในชีตแล้ว");
  await renameWorkbookTab(token, spreadsheetId, from, to);
  const metaFrom = projectMetaTabTitle(from);
  if (tabs.includes(metaFrom) && !tabs.includes(projectMetaTabTitle(to))) {
    await renameWorkbookTab(token, spreadsheetId, metaFrom, projectMetaTabTitle(to));
  }
  return { title: to };
}

export async function deleteProject(
  token: string,
  spreadsheetId: string,
  title: string,
): Promise<void> {
  const trimmed = title.trim();
  if (!isProjectCostTab(trimmed)) throw new Error("โปรเจกต์ไม่ถูกต้อง");
  await deleteWorkbookTabs(token, spreadsheetId, [trimmed, projectMetaTabTitle(trimmed)]);
}

/** โปรเจกต์ = แท็บที่หัวแถวขึ้นต้นด้วยหัวคอลัมน์ค่าใช้จ่าย (แท็บเปล่าเริ่มต้นของชีตไม่นับ) */
export async function listProjectTabs(token: string, spreadsheetId: string): Promise<ProjectTabSummary[]> {
  const titles = (await listWorkbookTabTitles(token, spreadsheetId)).filter(isProjectCostTab);
  const heads = await batchGetRanges(
    token,
    spreadsheetId,
    titles.map((tab) => `${quotedSheet(tab)}!A1`),
  );
  return titles
    .filter((_, index) => (heads[index]?.[0]?.[0] ?? "").trim() === PROJECT_COST_HEADERS[0])
    .sort((left, right) => left.localeCompare(right, "th"))
    .map((title) => ({ title, markupPct: DEFAULT_PROJECT_MARKUP_PCT }));
}

export async function createProjectTab(
  token: string,
  spreadsheetId: string,
  title: string,
  markupPct: number,
): Promise<{ title: string; markupPct: number }> {
  const trimmed = title.trim();
  if (!trimmed) throw new Error("ใส่ชื่อโปรเจกต์");
  if (!isProjectCostTab(trimmed)) throw new Error("ชื่อแท็บนี้ใช้ไม่ได้");
  const tabs = await listWorkbookTabTitles(token, spreadsheetId);
  if (tabs.includes(trimmed)) throw new Error("มีโปรเจกต์นี้ในชีตแล้ว");
  const pct = Math.min(1000, Math.max(0, Math.round(markupPct)));
  await ensureWorkbookTabs(token, spreadsheetId, [trimmed]);
  await writeTabHeaderRow(token, spreadsheetId, trimmed, PROJECT_COST_HEADERS);
  await ensureProjectCostTabNumberFormat(token, spreadsheetId, trimmed);
  return { title: trimmed, markupPct: pct };
}
