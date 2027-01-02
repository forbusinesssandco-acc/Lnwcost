import { afterEach, expect, it, vi } from "vitest";
import { SHEETS_SYNC_CHUNK } from "@/constants/sheets";
import { putQueueItems } from "@/lib/offline/db";
import { capturedSaveNotice } from "./save-followup";
import { syncCapturedQueueToSheet } from "./save-to-sheet";

vi.mock("@/lib/offline/db", () => ({
  getQueueItems: async (ids: string[]) => new Map(ids.map((id) => [id, { id, draft: { docId: id } }])),
  putQueueItems: vi.fn(),
}));
vi.mock("@/lib/companies/own-party", () => ({ detachOwnCompany: (draft: unknown) => draft }));
vi.mock("@/lib/sheets/pull-companies", () => ({ ensureCompaniesWithSheet: async () => [] }));
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

it("reports the confirmed first batch without resending it after a disconnect", async () => {
  const queueIds = Array.from({ length: SHEETS_SYNC_CHUNK * 2 + 1 }, (_, index) => String(index));
  const results = queueIds.slice(0, SHEETS_SYNC_CHUNK).map((docId) => ({ docId, ok: true }));
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ results })).mockRejectedValueOnce(new Error("offline")));
  const result = await syncCapturedQueueToSheet({
    spreadsheetId: "sheet", activeSpreadsheetId: "sheet", queueIds,
    signedIn: true, onlyQueueIds: null, onSheetByQueueId: new Map(),
  });
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(putQueueItems).toHaveBeenCalledTimes(1);
  expect(result.syncedDocIds).toEqual(queueIds.slice(0, SHEETS_SYNC_CHUNK));
  expect(result.processed).toBe(SHEETS_SYNC_CHUNK);
  expect(capturedSaveNotice(result, "")?.headline).toContain(`${SHEETS_SYNC_CHUNK} จาก ${queueIds.length}`);
  expect(result.lastError).toContain("ตรวจสอบ");
});
