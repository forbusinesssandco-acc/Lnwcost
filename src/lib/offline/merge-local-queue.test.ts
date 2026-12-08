import { beforeEach, describe, expect, it, vi } from "vitest";
import type { QueueRecord } from "@/lib/offline/db";

const { listQueue, putQueueItem, deleteQueueItem, queueId } = vi.hoisted(() => ({
  listQueue: vi.fn<(accountId: string) => Promise<QueueRecord[]>>(),
  putQueueItem: vi.fn(),
  deleteQueueItem: vi.fn(),
  queueId: (accountId: string, hash: string) => `${accountId}:${hash}`,
}));

vi.mock("@/lib/offline/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/offline/db")>();
  return {
    ...actual,
    listQueue,
    putQueueItem,
    deleteQueueItem,
    queueId,
  };
});

import { mergeLocalQueueIntoAccount } from "@/lib/offline/merge-local-queue";

function stubLocal(hash: string): QueueRecord {
  return {
    id: queueId("__local__", hash),
    accountId: "__local__",
    hash,
    status: "queued",
    fileName: "a.pdf",
    mimeType: "application/pdf",
    draft: {
      docId: hash,
      docType: "quote",
      docNumber: "",
      docDate: "",
      supplierName: "",
      vatMode: "inclusive",
      billDiscount: "0",
      statedTotal: "0",
      currency: "THB",
      source: "pdf",
      contentHash: hash,
      note: "",
      lines: [],
    },
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("mergeLocalQueueIntoAccount", () => {
  beforeEach(() => {
    listQueue.mockReset();
    putQueueItem.mockReset();
    deleteQueueItem.mockReset();
  });

  it("removes local rows when the account queue already has the same hash", async () => {
    const hash = "same-hash";
    const localItem = stubLocal(hash);
    const sub = "google-sub";
    listQueue.mockImplementation(async (accountId) => {
      if (accountId === "__local__") return [localItem];
      if (accountId === sub) return [{ ...localItem, id: queueId(sub, hash), accountId: sub }];
      return [];
    });

    await mergeLocalQueueIntoAccount(sub);

    expect(putQueueItem).not.toHaveBeenCalled();
    expect(deleteQueueItem).toHaveBeenCalledWith(localItem.id);
  });
});