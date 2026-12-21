import { isProjectCostTab, isProjectMetaTab, projectMetaTabTitle } from "@/constants/projects";
import { DriveError, renameDriveFolder, resolveIssuedKindFolder } from "@/lib/drive/files";
import {
  DRIVE_V3,
  KIND_SHEET_MARK,
  SHEETS_V4,
  SHEET_MIME,
  SheetsError,
  googleFetch,
  renameSpreadsheet,
  spreadsheetMeta,
} from "@/lib/sheets/google-sheets-client";
import { deleteWorkbookTabs, listKindMarkedSpreadsheetFiles } from "@/lib/sheets/google";
import { tokenKey } from "@/lib/sheets/quota";

/** ชีต «โปรเจกต์» ในโฟลเดอร์ «โปรเจกต์» — แยกจากฐานข้อมูลรวม; โปรเจกต์ละหนึ่งแท็บ */
export const PROJECT_SHEET_KIND = "project";
const PROJECT_WORKBOOK_TITLE = "โปรเจกต์";

// shortcut: จำผลต่อโทเคนในหน่วยความจำของเซิร์ฟเวอร์ตัวเดียว คำขอแรกพร้อมกันข้ามอินสแตนซ์อาจสร้างชีตซ้ำ, ใช้ล็อกกลางเมื่อพบชีตโปรเจกต์ซ้ำจริง
const resolved = new Map<string, Promise<string>>();

/** รหัสชีตโปรเจกต์ของบัญชีนี้ — ไม่มีก็สร้าง แล้วย้ายแท็บโปรเจกต์เดิมออกจากฐานข้อมูลรวม */
export function resolveProjectSpreadsheet(token: string, mainSpreadsheetId: string): Promise<string> {
  const key = `${tokenKey(token)}:${mainSpreadsheetId}`;
  let pending = resolved.get(key);
  if (!pending) {
    // โทเคนหมุนทุกชั่วโมง คีย์เก่าไม่ถูกใช้อีก — ล้างเมื่อโตเกิน กันหน่วยความจำโตไม่หยุด
    if (resolved.size >= 500) resolved.clear();
    pending = ensureProjectSpreadsheet(token, mainSpreadsheetId).catch((error) => {
      resolved.delete(key);
      throw error;
    });
    resolved.set(key, pending);
  }
  return pending;
}

async function ensureProjectSpreadsheet(token: string, mainSpreadsheetId: string): Promise<string> {
  const marked = (await listKindMarkedSpreadsheetFiles(token, PROJECT_SHEET_KIND))[0];
  let id = marked?.id;
  const folder = await resolveIssuedKindFolder(token, PROJECT_SHEET_KIND, PROJECT_WORKBOOK_TITLE).catch(
    (error) => {
      throw error instanceof DriveError ? new SheetsError(error.status) : error;
    },
  );
  await renameLegacyProjectFolder(token, folder.id);
  if (!id) {
    // สร้างผ่าน Drive ครั้งเดียว: อยู่ในโฟลเดอร์และมีเครื่องหมายชนิดทันที ไม่มีสถานะครึ่งทาง
    const created = await googleFetch<{ id?: string }>(token, DRIVE_V3, {
      method: "POST",
      body: JSON.stringify({
        name: PROJECT_WORKBOOK_TITLE,
        mimeType: SHEET_MIME,
        parents: [folder.id],
        appProperties: { [KIND_SHEET_MARK]: PROJECT_SHEET_KIND },
      }),
    });
    if (!created.id) throw new SheetsError(502);
    id = created.id;
  } else if (marked?.title === "โครงการ") {
    await renameSpreadsheet(token, id, PROJECT_WORKBOOK_TITLE);
  }
  await moveProjectTabs(token, mainSpreadsheetId, id);
  // แท็บการตั้งค่ารุ่นเก่าเลิกใช้แล้ว (% เก็บต่อแถวในแท็บโปรเจกต์) — ลบของที่ย้ายมาก่อนหน้า
  const stale = (await spreadsheetMeta(token, id)).sheets.map((sheet) => sheet.title).filter(isProjectMetaTab);
  await deleteWorkbookTabs(token, id, stale);
  return id;
}

/** ชื่อเก่าบน Drive ที่ระบบเคยสร้าง — เปลี่ยนเฉพาะเมื่อยังเป็น «โครงการ» */
async function renameLegacyProjectFolder(token: string, folderId: string) {
  const meta = await googleFetch<{ name?: string }>(
    token,
    `${DRIVE_V3}/${encodeURIComponent(folderId)}?fields=name`,
  );
  if ((meta.name ?? "").trim() !== "โครงการ") return;
  await renameDriveFolder(token, folderId, PROJECT_WORKBOOK_TITLE).catch((error) => {
    throw error instanceof DriveError ? new SheetsError(error.status) : error;
  });
}

/** แท็บที่ย้าย: แท็บค่าใช้จ่ายที่มีแท็บ `__meta` คู่กัน (รุ่นเก่าสร้างคู่เสมอ) — แท็บอื่นของผู้ใช้ไม่แตะ; ย้ายเฉพาะแท็บค่าใช้จ่าย แท็บ `__meta` ลบทิ้ง */
export function projectTabPairs<T extends { title: string }>(sheets: T[]): [T, T][] {
  const byTitle = new Map(sheets.map((sheet) => [sheet.title, sheet]));
  const pairs: [T, T][] = [];
  for (const sheet of sheets) {
    const meta = isProjectCostTab(sheet.title) ? byTitle.get(projectMetaTabTitle(sheet.title)) : undefined;
    if (meta) pairs.push([sheet, meta]);
  }
  return pairs;
}

async function moveProjectTabs(token: string, mainSpreadsheetId: string, projectSpreadsheetId: string) {
  if (mainSpreadsheetId === projectSpreadsheetId) return;
  const pairs = projectTabPairs((await spreadsheetMeta(token, mainSpreadsheetId)).sheets);
  if (pairs.length === 0) return;
  const taken = new Set((await spreadsheetMeta(token, projectSpreadsheetId)).sheets.map((sheet) => sheet.title));
  for (const pair of pairs) {
    // ย้ายเฉพาะแท็บค่าใช้จ่าย; ชื่อซ้ำในชีตโปรเจกต์: ไม่เขียนทับและไม่ลบต้นทาง
    const tab = pair[0];
    if (taken.has(tab.title)) continue;
    const copy = await googleFetch<{ sheetId?: number }>(
      token,
      `${SHEETS_V4}/${mainSpreadsheetId}/sheets/${tab.sheetId}:copyTo`,
      { method: "POST", body: JSON.stringify({ destinationSpreadsheetId: projectSpreadsheetId }) },
    );
    if (copy.sheetId == null) throw new SheetsError(502);
    await googleFetch(token, `${SHEETS_V4}/${projectSpreadsheetId}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({
        requests: [
          { updateSheetProperties: { properties: { sheetId: copy.sheetId, title: tab.title }, fields: "title" } },
        ],
      }),
    });
    // ลบต้นทางหลังคัดลอกและตั้งชื่อสำเร็จเท่านั้น
    await deleteWorkbookTabs(
      token,
      mainSpreadsheetId,
      pair.map((tab) => tab.title),
    );
  }
}

/** ไฟล์ในโฟลเดอร์โปรเจกต์ที่ชื่อตรงกับแท็บ — ไม่แตะชีตและโฟลเดอร์หลัก */
export async function renameProjectDriveItems(
  token: string,
  projectSpreadsheetId: string,
  from: string,
  to: string,
): Promise<void> {
  const oldName = from.trim();
  const newName = to.trim();
  if (!oldName || !newName || oldName === newName) return;
  const folder = await resolveIssuedKindFolder(token, PROJECT_SHEET_KIND, PROJECT_WORKBOOK_TITLE).catch((error) => {
    throw error instanceof DriveError ? new SheetsError(error.status) : error;
  });
  const escaped = oldName.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const params = new URLSearchParams({
    q: `'${folder.id}' in parents and name='${escaped}' and trashed=false`,
    fields: "files(id)",
    pageSize: "20",
    spaces: "drive",
  });
  const found = await googleFetch<{ files?: { id?: string }[] }>(token, `${DRIVE_V3}?${params.toString()}`);
  for (const file of found.files ?? []) {
    const id = file.id?.trim() ?? "";
    if (!id || id === projectSpreadsheetId || id === folder.id) continue;
    await renameDriveFolder(token, id, newName).catch((error) => {
      throw error instanceof DriveError ? new SheetsError(error.status) : error;
    });
  }
}
