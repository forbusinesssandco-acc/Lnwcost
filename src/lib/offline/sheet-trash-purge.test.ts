import { afterEach, describe, expect, it, vi } from "vitest";
import { isServerTrashId, purgeSheetTrashRecord, type SheetTrashRecord } from "@/lib/offline/sheet-trash";

const sampleRecord = (id: string): SheetTrashRecord => ({
  id,
  accountId: "acct",
  spreadsheetId: "sheet123456789012345678",
  supplierName: "ทดสอบ",
  supplierId: "",
  docIds: ["doc1"],
  deletedAt: new Date().toISOString(),
  snapshot: { docIds: ["doc1"], tabs: {}, purchaseFolderIds: [] },
  driveFileIds: [],
});

describe("isServerTrashId", () => {
  it("accepts UUID v4 ids", () => {
    expect(isServerTrashId("a1b2c3d4-e5f6-4178-9abc-def012345678")).toBe(true);
  });

  it("rejects local composite ids", () => {
    expect(isServerTrashId("acct:doc1:1730000000000")).toBe(false);
  });
});

describe("purgeSheetTrashRecord", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not purge local when server DELETE fails", async () => {
    const id = "a1b2c3d4-e5f6-4178-9abc-def012345678";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 502,
        json: async () => ({ error: "ลบไม่สำเร็จ" }),
      }),
    );
    const result = await purgeSheetTrashRecord(sampleRecord(id));
    expect(result).toEqual({ ok: false, message: "ลบไม่สำเร็จ" });
    expect(fetch).toHaveBeenCalledWith(`/api/sheets/trash?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  });

  it("calls server DELETE for UUID trash ids", async () => {
    const id = "b2c3d4e5-f6a7-4189-abcd-ef0123456789";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
      }),
    );
    const result = await purgeSheetTrashRecord(sampleRecord(id));
    expect(result.ok).toBe(true);
    expect(fetch).toHaveBeenCalledOnce();
  });
});