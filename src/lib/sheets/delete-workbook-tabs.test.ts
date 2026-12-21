import { afterEach, describe, expect, it, vi } from "vitest";
import { deleteWorkbookTabs } from "@/lib/sheets/google";

const spreadsheetId = "sheet-id-1234567890abcd";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("deleteWorkbookTabs", () => {
  it("adds a spare sheet before deleting the last tab", async () => {
    const bodies: unknown[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.includes("fields=")) {
        return Response.json({
          properties: { title: "โปรเจกต์" },
          sheets: [{ properties: { title: "โครงการสนามบิน", sheetId: 7 } }],
        });
      }
      if (target.includes(":batchUpdate")) {
        bodies.push(JSON.parse(String(init?.body)));
        return Response.json({});
      }
      return new Response("unexpected", { status: 500 });
    });

    await deleteWorkbookTabs("tok-last", spreadsheetId, ["โครงการสนามบิน"]);
    expect(bodies).toEqual([
      { requests: [{ addSheet: { properties: { title: "ชีตว่าง" } } }] },
      { requests: [{ deleteSheet: { sheetId: 7 } }] },
    ]);
  });

  it("deletes a tab without adding a spare when another sheet remains", async () => {
    const bodies: unknown[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.includes("fields=")) {
        return Response.json({
          properties: { title: "โปรเจกต์" },
          sheets: [
            { properties: { title: "สนามกอล์ฟ", sheetId: 1 } },
            { properties: { title: "โครงการสนามบิน", sheetId: 2 } },
          ],
        });
      }
      if (target.includes(":batchUpdate")) {
        bodies.push(JSON.parse(String(init?.body)));
        return Response.json({});
      }
      return new Response("unexpected", { status: 500 });
    });

    await deleteWorkbookTabs("tok-keep", spreadsheetId, ["สนามกอล์ฟ"]);
    expect(bodies).toEqual([{ requests: [{ deleteSheet: { sheetId: 1 } }] }]);
  });
});
