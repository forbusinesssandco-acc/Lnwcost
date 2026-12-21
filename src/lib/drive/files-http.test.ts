import { afterEach, describe, expect, it, vi } from "vitest";
import { DriveError, listLnwcostFolders, trashDriveFile } from "@/lib/drive/files";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Drive HTTP", () => {
  it("retries a folder list after Google answers 429", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      if (calls === 1) return new Response("busy", { status: 429, headers: { "Retry-After": "0.001" } });
      return Response.json({ files: [{ id: "folder-1", name: "ใบสั่งซื้อ" }] });
    });

    await expect(listLnwcostFolders("drive-tok-429")).resolves.toEqual([{ id: "folder-1", name: "ใบสั่งซื้อ" }]);
    expect(calls).toBe(2);
  });

  it("reuses a recent folder list instead of calling Drive again", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      return Response.json({ files: [{ id: "folder-2", name: "ใบเสนอราคา" }] });
    });

    const first = await listLnwcostFolders("drive-tok-cache");
    const second = await listLnwcostFolders("drive-tok-cache");
    expect(first).toEqual(second);
    expect(calls).toBe(1);
  });

  it("reads Drive again after the short list cache expires", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      return Response.json({ files: [{ id: "folder-4", name: "ใบเสร็จ" }] });
    });

    await listLnwcostFolders("drive-tok-ttl");
    await new Promise((resolve) => setTimeout(resolve, 3_100));
    await listLnwcostFolders("drive-tok-ttl");
    expect(calls).toBe(2);
  });

  it("reads Drive again after a trash write", async () => {
    let lists = 0;
    vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
      if ((init?.method ?? "GET").toUpperCase() === "PATCH") return new Response(null, { status: 200 });
      lists += 1;
      return Response.json({ files: [{ id: "folder-3", name: "ใบกำกับ" }] });
    });

    await listLnwcostFolders("drive-tok-bust");
    await trashDriveFile("drive-tok-bust", "file-id-1234567890");
    await listLnwcostFolders("drive-tok-bust");
    expect(lists).toBe(2);
  });

  it("does not retry a trash write after Google answers 500", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      return new Response("nope", { status: 500 });
    });

    await expect(trashDriveFile("drive-tok-500", "file-id-1234567890")).rejects.toBeInstanceOf(DriveError);
    expect(calls).toBe(1);
  });
});
