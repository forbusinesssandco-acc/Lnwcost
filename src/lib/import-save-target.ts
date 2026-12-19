import {
  forgetSheet,
  isRetiredBundleLinkedSheet,
  readLinkedSheets,
  rememberSheet,
  sheetsForAccount,
  type LinkedSheet,
} from "@/lib/linked-sheets";
import { fetchLinkedSheetSchemaIds } from "@/lib/sheets/schema-client";
import { isOpaqueSpreadsheetLabel } from "@/lib/sync-target-labels";
import { DATABASE_SHEET_TITLE } from "@/lib/sheet-title";

export type ImportSaveTargetDeps = {
  accountId: string;
  activeSpreadsheetId: string;
  onDropDead: (spreadsheetId: string) => void;
};

export function importSheetDisplayTitle(sheet: LinkedSheet): string {
  const title = sheet.title.trim();
  if (title && title !== sheet.id && !isOpaqueSpreadsheetLabel(title)) return title;
  return DATABASE_SHEET_TITLE;
}

/** ชีตที่ลิงก์แล้วและชื่ออ่านได้ — ก่อนตรวจ schema */
export function importSaveSheetCandidates(accountId: string, activeSpreadsheetId: string): LinkedSheet[] {
  return sheetsForAccount(accountId, activeSpreadsheetId).filter((row) => {
    const title = row.title.trim();
    return title && title !== row.id && !isOpaqueSpreadsheetLabel(title) && !isRetiredBundleLinkedSheet(title);
  });
}

/** คงชีตที่ยังมีใน Drive (ไม่รวมถังขยะ) — ตัดรายการ local ที่ค้าง */
export function filterLinkedSheetsOnDrive(
  sheets: LinkedSheet[],
  files: { id: string }[],
  trashedIds: string[],
): LinkedSheet[] {
  const trashed = new Set(trashedIds.map((id) => id.trim()).filter(Boolean));
  const live = new Set(
    files
      .map((file) => file.id.trim())
      .filter((id) => id.length > 0 && !trashed.has(id)),
  );
  return sheets.filter((row) => live.has(row.id.trim()));
}

export function uniqueLinkedSheetsById(sheets: LinkedSheet[]): LinkedSheet[] {
  const seen = new Set<string>();
  const out: LinkedSheet[] = [];
  for (const row of sheets) {
    const id = row.id.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, title: row.title });
  }
  return out;
}

function pruneLinkedSheetsAbsentFromDrive(
  accountId: string,
  files: { id: string }[],
  trashedIds: string[],
): void {
  const trashed = new Set(trashedIds.map((id) => id.trim()).filter(Boolean));
  const live = new Set(files.map((file) => file.id.trim()).filter(Boolean));
  for (const row of readLinkedSheets(accountId)) {
    const id = row.id.trim();
    if (!id || trashed.has(id) || !live.has(id)) forgetSheet(accountId, id);
  }
}

async function fetchDriveSpreadsheetListing(): Promise<{
  files: { id: string; title: string }[];
  trashedIds: string[];
} | null> {
  const filesResponse = await fetch("/api/sheets/files");
  const filesData = (await filesResponse.json().catch(() => ({}))) as {
    files?: { id: string; title: string }[];
    trashedIds?: string[];
  };
  if (!filesResponse.ok || !filesData.files) return null;
  return { files: filesData.files, trashedIds: filesData.trashedIds ?? [] };
}

export async function listCompatibleImportSheets(
  accountId: string,
  activeSpreadsheetId: string,
): Promise<LinkedSheet[]> {
  const candidates = importSaveSheetCandidates(accountId, activeSpreadsheetId);
  if (candidates.length === 0) return [];
  const matchingIds = await fetchLinkedSheetSchemaIds(
    accountId,
    candidates.map((row) => row.id),
  );
  const idSet = new Set(matchingIds);
  let compatible = candidates.filter((row) => idSet.has(row.id));
  const drive = await fetchDriveSpreadsheetListing();
  if (drive) {
    pruneLinkedSheetsAbsentFromDrive(accountId, drive.files, drive.trashedIds);
    compatible = filterLinkedSheetsOnDrive(compatible, drive.files, drive.trashedIds);
  }
  return uniqueLinkedSheetsById(compatible);
}

export function resolveDefaultImportSheetId(compatible: LinkedSheet[], activeSpreadsheetId: string): string {
  const active = activeSpreadsheetId.trim();
  if (active && compatible.some((row) => row.id === active)) return active;
  const database = compatible.find((row) => row.title.trim() === DATABASE_SHEET_TITLE);
  if (database) return database.id;
  return compatible[0]?.id ?? "";
}

export async function spreadsheetReachable(spreadsheetId: string): Promise<boolean> {
  const id = spreadsheetId.trim();
  if (!id) return false;
  const response = await fetch(
    `/api/sheets/history?spreadsheetId=${encodeURIComponent(id)}&view=owner`,
  );
  return response.ok;
}

/** สร้างหรือรับชีตชื่อ ฐานข้อมูลรวม เมื่อไม่มีชีต schema ตรง */
export async function ensureDatabaseSpreadsheetId(deps: ImportSaveTargetDeps): Promise<string | null> {
  const title = DATABASE_SHEET_TITLE;
  const linked = readLinkedSheets(deps.accountId);
  const filesResponse = await fetch("/api/sheets/files");
  const filesData = (await filesResponse.json().catch(() => ({}))) as {
    files?: { id: string; title: string }[];
    trashedIds?: string[];
  };
  const trashed = new Set(filesData.trashedIds ?? []);
  const candidate = (id: string | undefined) => Boolean(id?.trim() && !trashed.has(id.trim()));

  const byTitle = linked.find((row) => row.title.trim() === title);
  if (byTitle?.id && candidate(byTitle.id)) {
    if (await spreadsheetReachable(byTitle.id)) return byTitle.id;
    deps.onDropDead(byTitle.id);
  } else if (byTitle?.id) {
    deps.onDropDead(byTitle.id);
  }

  const adopted = (filesData.files ?? []).find((file) => file.title.trim() === title);
  if (adopted?.id && candidate(adopted.id) && (await spreadsheetReachable(adopted.id))) {
    rememberSheet(deps.accountId, { id: adopted.id, title });
    return adopted.id;
  }

  const activeId = deps.activeSpreadsheetId.trim();
  if (activeId && candidate(activeId)) {
    const response = await fetch(
      `/api/sheets/history?spreadsheetId=${encodeURIComponent(activeId)}&view=owner`,
    );
    const data = (await response.json().catch(() => ({}))) as { title?: string };
    const activeTitle = data.title?.trim() ?? "";
    if (response.ok && activeTitle === title) {
      rememberSheet(deps.accountId, { id: activeId, title });
      return activeId;
    }
    if (!response.ok) deps.onDropDead(activeId);
  } else if (activeId) {
    deps.onDropDead(activeId);
  }

  const response = await fetch("/api/sheets/create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    spreadsheetId?: string;
    title?: string;
  };
  if (!response.ok || !data.spreadsheetId) return null;
  const createdTitle = data.title?.trim() || title;
  rememberSheet(deps.accountId, { id: data.spreadsheetId, title: createdTitle });
  return data.spreadsheetId;
}

export type ResolveImportSaveTargetResult =
  | { kind: "pick"; compatible: LinkedSheet[]; defaultId: string }
  | { kind: "ready"; spreadsheetId: string; sheetTitle: string };

/** ชีตสำหรับบันทึกใบออก/สั่งซื้อ — ใช้ชีตที่เชื่อมแล้วก่อนเสนอสร้างใหม่ */
export async function resolveIssuedDocSpreadsheetId(deps: ImportSaveTargetDeps): Promise<string | null> {
  const active = deps.activeSpreadsheetId.trim();
  if (active) {
    const compatible = await listCompatibleImportSheets(deps.accountId, active);
    if (compatible.some((row) => row.id === active)) return active;
  }
  const compatible = await listCompatibleImportSheets(deps.accountId, "");
  const fromList = resolveDefaultImportSheetId(compatible, "");
  if (fromList) return fromList;
  return ensureDatabaseSpreadsheetId(deps);
}

export async function resolveImportSaveTarget(
  deps: ImportSaveTargetDeps,
): Promise<ResolveImportSaveTargetResult | null> {
  const compatible = await listCompatibleImportSheets(deps.accountId, deps.activeSpreadsheetId);
  if (compatible.length >= 2) {
    return {
      kind: "pick",
      compatible,
      defaultId: resolveDefaultImportSheetId(compatible, deps.activeSpreadsheetId),
    };
  }
  if (compatible.length === 1) {
    const sheet = compatible[0]!;
    return {
      kind: "ready",
      spreadsheetId: sheet.id,
      sheetTitle: importSheetDisplayTitle(sheet),
    };
  }
  const spreadsheetId = await ensureDatabaseSpreadsheetId(deps);
  if (!spreadsheetId) return null;
  const linked = readLinkedSheets(deps.accountId).find((row) => row.id === spreadsheetId);
  return {
    kind: "ready",
    spreadsheetId,
    sheetTitle: linked ? importSheetDisplayTitle(linked) : DATABASE_SHEET_TITLE,
  };
}