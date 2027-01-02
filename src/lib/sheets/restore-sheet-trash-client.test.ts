import { afterEach, describe, expect, it, vi } from "vitest";
import type { SheetTrashRecord } from "@/lib/offline/sheet-trash";
import { restoreSheetTrashRecord } from "@/lib/sheets/restore-sheet-trash-client";
import { listQueue, putQueueItem, type QueueRecord } from "@/lib/offline/db";

vi.mock("@/lib/offline/db", () => ({
  listQueue: vi.fn().mockResolvedValue([]),
  putQueueItem: vi.fn(),
}));

vi.mock("@/lib/offline/sheet-trash", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/offline/sheet-trash")>();
  return {
    ...actual,
    deleteSheetTrash: vi.fn().mockResolvedValue(undefined),
    isServerTrashId: (id: string) => /^[0-9a-f-]{36}$/i.test(id),
  };
});

vi.mock("@/lib/sheets/client-fetch-cache", () => ({
  invalidateSpreadsheetClientCache: vi.fn(),
}));

vi.mock("@/lib/companies/store", () => ({
  rememberIssuedDocsFromSnapshot: vi.fn().mockResolvedValue(undefined),
}));

const record: SheetTrashRecord = {
  id: "a1b2c3d4-e5f6-4178-9abc-def012345678",
  accountId: "acct",
  spreadsheetId: "sheet123456789012345678",
  supplierName: "ทดสอบ",
  supplierId: "",
  docIds: ["doc1"],
  deletedAt: new Date().toISOString(),
  snapshot: { docIds: ["doc1"], tabs: {}, purchaseFolderIds: [] },
  driveFileIds: [],
};

describe("restoreSheetTrashRecord", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([true, false])("restores only known file associations and reports missing files (mapping %s)", async (mapped) => {
    const docIds = ["doc1", "doc2"];
    vi.mocked(listQueue).mockResolvedValueOnce(docIds.map((docId) => ({ draft: { docId } } as QueueRecord)));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ ok: true, driveMissed: 1 })));
    const result = await restoreSheetTrashRecord({
      record: {
        ...record, docIds, driveFileIds: ["second-file", "first-file"],
        snapshot: { ...record.snapshot, docIds, driveByDocId: mapped ? { doc1: "first-file", doc2: "second-file" } : undefined },
      },
      refreshQueue: vi.fn(),
    });
    expect(result.ok).toBe(true);
    expect(result.warning).toContain("ไม่ครบ 1");
    expect(vi.mocked(putQueueItem).mock.calls.map(([item]) => item.driveFileId))
      .toEqual(mapped ? ["first-file", "second-file"] : [undefined, undefined]);
  });

  it("does not touch trash when restore API fails", async () => {
    const { deleteSheetTrash } = await import("@/lib/offline/sheet-trash");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        json: async () => ({ error: "ใบนี้มีในชีตแล้ว ไม่กู้คืนซ้ำ" }),
      }),
    );
    const result = await restoreSheetTrashRecord({
      record,
      refreshQueue: vi.fn().mockResolvedValue(undefined),
    });
    expect(result.ok).toBe(false);
    expect(deleteSheetTrash).not.toHaveBeenCalled();
  });

  it("sends trashId for server trash rows", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ ok: true, driveMissed: 0 }),
      }),
    );
    await restoreSheetTrashRecord({
      record,
      refreshQueue: vi.fn().mockResolvedValue(undefined),
    });
    expect(fetch).toHaveBeenCalledWith(
      "/api/sheets/restore",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining(record.id),
      }),
    );
  });
});
