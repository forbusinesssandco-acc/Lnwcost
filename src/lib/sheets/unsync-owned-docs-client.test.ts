import { afterEach, expect, it, vi } from "vitest";
import { putQueueItem } from "@/lib/offline/db";
import { unsyncOwnedDocsClient } from "./unsync-owned-docs-client";

const rows = ["one", "two"].map((id) => ({
  id, accountId: "account", draft: { docId: id }, driveFileId: "file-" + id, status: "synced",
}));
vi.mock("@/lib/offline/db", () => ({
  listQueue: async () => rows,
  getQueueItem: async (id: string) => rows.find((row) => row.id === id),
  putQueueItem: vi.fn(),
}));
vi.mock("@/lib/offline/sheet-trash", () => ({ saveTrashFromDelete: vi.fn() }));
const options = {
  accountId: "account", spreadsheetId: "sheet", signedIn: true, docIds: ["one", "two"], refreshQueue: vi.fn(),
};
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

it.each([404, 502, 200])("preserves Drive and queue without proof of deletion (HTTP %i)", async (status) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ removed: 0 }, { status })));
  expect((await unsyncOwnedDocsClient(options)).ok).toBe(false);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(putQueueItem).not.toHaveBeenCalled();
});

it("limits Drive cleanup and queue changes to documents the sheet actually removed", async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({
      removed: 1, trashId: "trash", snapshot: { docIds: ["two"], driveByDocId: { two: "file-two" } },
    }))
    .mockResolvedValueOnce(Response.json({ trashed: ["file-two"] }));
  vi.stubGlobal("fetch", request);
  const result = await unsyncOwnedDocsClient(options);
  expect(result.message).toContain("1 จาก 2");
  expect(JSON.parse(request.mock.calls[0][1].body).driveByDocId).toEqual({ one: "file-one", two: "file-two" });
  expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({ fileIds: ["file-two"] });
  expect(putQueueItem).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: "two", status: "queued", driveFileId: undefined }));
});
