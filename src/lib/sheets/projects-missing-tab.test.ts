import { afterEach, describe, expect, it, vi } from "vitest";
import { PROJECT_COST_HEADERS } from "@/constants/projects";
import { googleFetch } from "@/lib/sheets/google-sheets-client";
import { readProjectDetail } from "@/lib/sheets/projects";

const spreadsheetId = "sheet-id-1234567890abcd";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("readProjectDetail missing tab", () => {
  it("does not read values when the project tab is absent", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      const target = String(url);
      calls.push(target);
      if (target.includes("fields=")) {
        return Response.json({
          properties: { title: "โปรเจกต์" },
          sheets: [{ properties: { title: "แท็บอื่น", sheetId: 1 } }],
        });
      }
      return new Response("should not read missing tab", { status: 500 });
    });

    await expect(readProjectDetail("tok", spreadsheetId, "สนามกอล์ฟ")).rejects.toThrow("ไม่พบโปรเจกต์ในชีต");
    expect(calls.some((call) => call.includes("/values/"))).toBe(false);
  });

  it("reads values after the tab exists", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      const target = String(url);
      if (target.includes("fields=")) {
        return Response.json({
          properties: { title: "โปรเจกต์" },
          sheets: [{ properties: { title: "สนามกอล์ฟ", sheetId: 1 } }],
        });
      }
      if (target.includes("/values/")) {
        return Response.json({ values: [[...PROJECT_COST_HEADERS]] });
      }
      return new Response("unexpected", { status: 500 });
    });

    await expect(readProjectDetail("tok-exist", spreadsheetId, "สนามกอล์ฟ")).resolves.toMatchObject({
      title: "สนามกอล์ฟ",
      expenseRowCount: 0,
    });
  });
});

describe("googleFetch inflight", () => {
  it("does not leave a rejected GET as unhandled", async () => {
    const seen: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      seen.push(reason);
    };
    process.on("unhandledRejection", onUnhandled);
    vi.stubGlobal("fetch", async () => new Response("nope", { status: 400 }));
    try {
      await expect(
        googleFetch("tok-400", `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/x`),
      ).rejects.toMatchObject({ status: 400 });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(seen).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
