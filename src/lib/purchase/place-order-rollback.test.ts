import { afterEach, describe, expect, it, vi } from "vitest";
import { rollbackPlacedPurchase } from "@/lib/purchase/place-order";

describe("rollbackPlacedPurchase", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reverts only the operation's purchase and created files, then restores the moved quote snapshot", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const snapshot = { parents: ["folder-old"], name: "quote.pdf", appProperties: { lnwcost: "uploads" } };
    await rollbackPlacedPurchase({
      spreadsheetId: "sheet-id",
      purchaseId: "purchase-id",
      poFileId: "po-file",
      quoteUploadId: "new-quote-file",
      movedQuote: { fileId: "existing-quote-file", snapshot, operationId: "2b49d5ad-53a7-45c9-9d07-4c3d72328a9c" },
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({ method: "POST" });
    expect(JSON.parse(fetchMock.mock.calls[1]?.[1]?.body as string)).toEqual({ fileIds: ["po-file", "new-quote-file"] });
    expect(JSON.parse(fetchMock.mock.calls[2]?.[1]?.body as string)).toMatchObject({ operationId: "2b49d5ad-53a7-45c9-9d07-4c3d72328a9c", fileId: "existing-quote-file", restore: snapshot });
  });

  it("reports a failed Drive cleanup instead of silently swallowing it", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    await expect(rollbackPlacedPurchase({ spreadsheetId: "sheet-id", poFileId: "po-file" })).rejects.toThrow("rollback_drive_files_failed");
  });
});
