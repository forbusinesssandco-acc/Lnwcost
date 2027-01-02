import { SHEETS_SYNC_CHUNK } from "@/constants/sheets";
import { detachOwnCompany } from "@/lib/companies/own-party";
import { resolveImportSaveTarget, type ImportSaveTargetDeps } from "@/lib/import-save-target";
import { getQueueItems, putQueueItems, type QueueRecord } from "@/lib/offline/db";
import { ensureCompaniesWithSheet } from "@/lib/sheets/pull-companies";
import type { LinkedSheet } from "@/lib/linked-sheets";

export type ImportSaveResolveResult =
  | { kind: "pick"; compatible: LinkedSheet[]; defaultId: string }
  | { kind: "confirm"; spreadsheetId: string; sheetTitle: string };

export async function resolveImportSaveFlow(
  deps: ImportSaveTargetDeps,
): Promise<ImportSaveResolveResult | null> {
  const result = await resolveImportSaveTarget(deps);
  if (!result) return null;
  if (result.kind === "pick") {
    return { kind: "pick", compatible: result.compatible, defaultId: result.defaultId };
  }
  return { kind: "confirm", spreadsheetId: result.spreadsheetId, sheetTitle: result.sheetTitle };
}

export type CapturedSaveDocOutcome = {
  fileName: string;
  kind: "saved" | "catalog" | "skipped";
  catalogChanges: string[];
};

export type SyncCapturedQueueResult = {
  ok: number;
  failed: number;
  lastError: string;
  skippedFileNames: string[];
  syncedDocIds: string[];
  docOutcomes: CapturedSaveDocOutcome[];
  total: number;
  processed: number;
  allAlreadySaved: boolean;
};

export async function syncCapturedQueueToSheet(options: {
  spreadsheetId: string;
  queueIds: string[];
  onlyQueueIds: string[] | null;
  onSheetByQueueId: Map<string, boolean>;
  signedIn: boolean;
  activeSpreadsheetId: string;
  onProgress?: (processed: number, total: number) => void;
}): Promise<SyncCapturedQueueResult> {
  const pending: QueueRecord[] = [];
  const idsToSave = options.onlyQueueIds ?? options.queueIds;
  const loaded = await getQueueItems(idsToSave);
  for (const id of idsToSave) {
    const item = loaded.get(id);
    if (!item) continue;
    if (options.onSheetByQueueId.get(id) === true) continue;
    pending.push(item);
  }
  const total = pending.length;
  if (total === 0) {
    return {
      ok: 0,
      failed: 0,
      lastError: "",
      skippedFileNames: [],
      syncedDocIds: [],
      docOutcomes: [],
      total: 0,
      processed: 0,
      allAlreadySaved: true,
    };
  }

  const companies = await ensureCompaniesWithSheet(options.activeSpreadsheetId, options.signedIn);
  let ok = 0;
  let failed = 0;
  let lastError = "";
  let processed = 0;
  const skippedFileNames: string[] = [];
  const syncedDocIds: string[] = [];
  const docOutcomes: CapturedSaveDocOutcome[] = [];

  for (let index = 0; index < pending.length; index += SHEETS_SYNC_CHUNK) {
    const chunk = pending.slice(index, index + SHEETS_SYNC_CHUNK);
    const detached: QueueRecord[] = [];
    const drafts = chunk.map((item) => {
      const draft = detachOwnCompany(item.draft, companies);
      if (draft !== item.draft) {
        item.draft = draft;
        detached.push({ ...item, updatedAt: new Date().toISOString() });
      }
      return draft;
    });
    try {
      if (detached.length) await putQueueItems(detached);
    } catch {
      lastError = "บันทึกร่างในเครื่องไม่ได้ หยุดส่งรายการที่เหลือแล้ว";
      break;
    }
    const response = await fetch("/api/sheets/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spreadsheetId: options.spreadsheetId, drafts }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as {
      error?: string;
      results?: {
        docId: string;
        ok: boolean;
        unchanged?: boolean;
        catalogUpdated?: boolean;
        catalogChanges?: string[];
        error?: string;
      }[];
    };
    if (!response?.ok || !Array.isArray(data?.results)) {
      lastError = data?.error || "ยืนยันผลชุดล่าสุดไม่ได้ กรุณาตรวจสอบชีตก่อนบันทึกอีกครั้ง";
      break;
    }
    const byDoc = new Map(data.results.filter((result) => typeof result?.ok === "boolean").map((result) => [result.docId, result]));
    if (chunk.some((item) => !byDoc.has(item.draft.docId))) {
      lastError = "ได้รับผลไม่ครบ กรุณาตรวจสอบชุดล่าสุดในชีตก่อนบันทึกอีกครั้ง";
    }
    const written: QueueRecord[] = [];
    for (const item of chunk) {
      const result = byDoc.get(item.draft.docId);
      if (!result) continue;
      const succeeded = result.ok === true;
      const quoteUnchanged = succeeded && result?.unchanged === true;
      const catalogUpdated = quoteUnchanged && result?.catalogUpdated === true;
      const fileName = item.fileName || item.draft.docNumber || item.draft.docId;
      const error = result?.error ?? data.error ?? (succeeded ? undefined : "กรุณาตรวจสอบผลการบันทึกในชีต");
      written.push({
        ...item,
        status: succeeded ? "synced" : "failed",
        blob: item.blob,
        previewBlob: item.previewBlob ?? item.blob,
        error,
        updatedAt: new Date().toISOString(),
      });
      if (succeeded) syncedDocIds.push(item.draft.docId);
      if (quoteUnchanged && !catalogUpdated) {
        skippedFileNames.push(fileName);
        docOutcomes.push({ fileName, kind: "skipped", catalogChanges: [] });
      } else if (succeeded && quoteUnchanged && catalogUpdated) {
        ok += 1;
        docOutcomes.push({
          fileName,
          kind: "catalog",
          catalogChanges: result?.catalogChanges ?? [],
        });
      } else if (succeeded) {
        ok += 1;
        docOutcomes.push({ fileName, kind: "saved", catalogChanges: [] });
      } else {
        failed += 1;
        if (error) lastError = error;
      }
      processed += 1;
      options.onProgress?.(processed, total);
    }
    try {
      await putQueueItems(written);
    } catch {
      lastError = "ได้รับผลจากชีตแล้ว แต่อัปเดตคิวในเครื่องไม่ได้ กรุณาโหลดหน้าใหม่";
      break;
    }
    if (processed < index + chunk.length) break;
  }

  return {
    ok,
    failed,
    lastError,
    skippedFileNames,
    syncedDocIds,
    docOutcomes,
    total,
    processed,
    allAlreadySaved: false,
  };
}