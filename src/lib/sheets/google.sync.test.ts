import { afterEach, describe, expect, it, vi } from "vitest";
import { COMPANY_HEADERS, PURCHASE_HEADERS, PURCHASE_LINE_HEADERS, PURCHASE_SCOPE_WHOLE, QUOTE_HEADERS, REQUIRED_TABS, SUPPLIER_HEADERS } from "@/constants/sheets";
import { listPurchasePresence, quotedSheet, readHistoryTables, syncCompanyRecords, syncRecords } from "@/lib/sheets/google";
import type { SyncRecords } from "@/lib/sheets/rows";

const spreadsheetId = "sheet-id-1234567890abcd";

function metaBody() {
  return {
    properties: { title: "ต้นทุน" },
    sheets: REQUIRED_TABS.map((tab, index) => ({
      properties: { title: tab.title, sheetId: index + 1 },
    })),
  };
}

function valuesBody() {
  return {
    valueRanges: REQUIRED_TABS.map((tab) => ({ values: [[...tab.headers]] })),
  };
}

function document(docId: string, itemName: string): SyncRecords {
  return {
    quote: {
      doc_id: docId,
      created_by: "user-a",
      supplier_id: "sup-1",
      supplier_name: "ร้านเอ",
      doc_number: docId,
      created_at: "t",
    },
    supplier: { supplier_id: "sup-1", supplier_name: "ร้านเอ", created_at: "t" },
    lines: [{ doc_id: docId, item_row_id: "line-1", item_name: itemName, line_amount: "100", created_at: "t" }],
    history: [{ history_id: `${docId}:line-1`, doc_id: docId, item_row_id: "line-1", created_at: "t" }],
    payments: [],
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("quotedSheet", () => {
  it("quotes titles that contain spaces or apostrophes", () => {
    expect(quotedSheet("quotes_and_bills")).toBe("'quotes_and_bills'");
    expect(quotedSheet("งบ ราคา")).toBe("'งบ ราคา'");
    expect(quotedSheet("ร้าน'เอ")).toBe("'ร้าน''เอ'");
  });
});

describe("syncCompanyRecords", () => {
  it("reads only the companies tab when its headers are already complete", async () => {
    const calls: string[] = [];
    const logo = "data:image/jpeg;base64,abc";
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const target = String(url);
      calls.push(`${init?.method ?? "GET"} ${target}`);
      if (target.includes("fields=")) return Response.json(metaBody());
      if (target.includes("/values/") && decodeURIComponent(target).includes("companies")) {
        return Response.json({
          values: [[...COMPANY_HEADERS], COMPANY_HEADERS.map((header) => (header === "company_id" ? "co-1" : header === "company_name" ? "เดิม" : ""))],
        });
      }
      if (target.includes("values:batchUpdate")) {
        const body = JSON.parse(String(init?.body)) as { data: { range: string; values: string[][] }[] };
        const written = body.data.flatMap((entry) => entry.values).flat();
        expect(written).toContain("บริษัทใหม่");
        expect(written).toContain(logo);
        return Response.json({});
      }
      return new Response("unexpected", { status: 500 });
    });

    const result = await syncCompanyRecords("company-token", "company-sheet-fast", [
      { company_id: "co-1", company_name: "บริษัทใหม่", logo_data_url: logo },
    ]);
    expect(result.ok).toBe(true);
    expect(calls.some((call) => call.includes("values:batchGet"))).toBe(false);
    expect(calls.some((call) => decodeURIComponent(call).includes("quotes"))).toBe(false);
    expect(calls.filter((call) => call.includes("values:batchUpdate"))).toHaveLength(1);
  });
});

describe("syncRecords", () => {
  it("reads the workbook once and writes every document in one batch", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const target = String(url);
      calls.push(`${init?.method ?? "GET"} ${target}`);
      if (target.includes("values:batchGet")) return Response.json(valuesBody());
      if (target.includes("values:batchUpdate")) {
        const body = JSON.parse(String(init?.body)) as { data: { range: string; values: string[][] }[] };
        expect(body.data.some((entry) => entry.values.some((row) => row.includes("doc-1")))).toBe(true);
        expect(body.data.some((entry) => entry.values.some((row) => row.includes("doc-2")))).toBe(true);
        return Response.json({});
      }
      if (target.includes("drive.googleapis.com") && target.includes("fields=appProperties")) {
        return Response.json({ appProperties: {} });
      }
      if (target.includes("fields=")) return Response.json(metaBody());
      return Response.json({}, { status: 500 });
    });

    const results = await syncRecords(
      "token",
      spreadsheetId,
      [document("doc-1", "เหล็ก"), document("doc-2", "น๊อต")],
      "user-a",
    );
    expect(results.map((result) => result.ok)).toEqual([true, true]);
    expect(calls.filter((call) => call.startsWith("GET ") && call.includes("values:batchGet"))).toHaveLength(1);
    expect(calls.some((call) => call.startsWith("POST ") && call.includes("values:batchGet"))).toBe(false);
    expect(calls.filter((call) => call.includes("values:batchUpdate"))).toHaveLength(1);
    expect(calls.filter((call) => call.includes("/values/"))).toHaveLength(0);
    expect(calls.length).toBe(4);
  });

  it("retries a 429 and then finishes the write", async () => {
    let metas = 0;
    vi.stubGlobal("fetch", async (url: string) => {
      const target = String(url);
      if (target.includes("drive.googleapis.com") && target.includes("fields=appProperties")) {
        return Response.json({ appProperties: {} });
      }
      if (target.includes("fields=")) {
        metas += 1;
        if (metas === 1) return new Response("busy", { status: 429, headers: { "Retry-After": "0.001" } });
        return Response.json(metaBody());
      }
      if (target.includes("values:batchGet")) return Response.json(valuesBody());
      if (target.includes("values:batchUpdate")) return Response.json({});
      return Response.json({}, { status: 500 });
    });

    const [result] = await syncRecords("token-retry", spreadsheetId, [document("doc-9", "สายไฟ")], "user-a");
    expect(result?.ok).toBe(true);
    expect(metas).toBe(3);
  });

});

describe("readHistoryTables", () => {
  it("reads quotes and suppliers once when the workbook is already healthy", async () => {
    const id = "history-sheet-fast-path";
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      const target = String(url);
      calls.push(target);
      if (target.includes("owners")) return Response.json({ owners: [{ emailAddress: "owner@example.com" }] });
      if (target.includes("fields=")) return Response.json(metaBody());
      if (target.includes("values:batchGet")) {
        return Response.json({
          valueRanges: [
            { values: [[...QUOTE_HEADERS], ["doc-9"]] },
            { values: [[...SUPPLIER_HEADERS], ["sup-9", "ร้านบี"]] },
          ],
        });
      }
      return new Response("unexpected", { status: 500 });
    });

    const first = await readHistoryTables("history-token", id, "full");
    const second = await readHistoryTables("history-token", id, "full");

    expect(first.title).toBe("ต้นทุน");
    expect(first.ownerEmail).toBe("owner@example.com");
    expect(first.quotes[0]?.doc_id).toBe("doc-9");
    expect(first.suppliers[0]?.supplier_name).toBe("ร้านบี");
    expect(second.quotes[0]?.doc_id).toBe("doc-9");
    expect(calls.filter((call) => call.includes("values:batchGet"))).toHaveLength(1);
    expect(calls.some((call) => call.includes("line_items"))).toBe(false);
  });

  it("reads only the doc id column for the home presence check", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      const target = String(url);
      calls.push(target);
      if (target.includes("fields=")) return Response.json(metaBody());
      if (target.includes("values:batchGet")) {
        return Response.json({ valueRanges: [{ values: [["doc_id"], ["doc-1"], [" "], ["doc-2"]] }] });
      }
      return new Response("unexpected", { status: 500 });
    });

    const bundle = await readHistoryTables("history-ids-token", "history-sheet-ids", "ids");
    expect(bundle.quotes.map((row) => row.doc_id)).toEqual(["doc-1", "doc-2"]);
    expect(bundle.suppliers).toEqual([]);
    expect(calls).toHaveLength(2);
    expect(calls.some((call) => call.includes("fields="))).toBe(true);
    expect(calls.some((call) => call.match(/A(?::|%3A)A/))).toBe(true);
  });
});

describe("listPurchasePresence", () => {
  it("reads the two purchase tabs once when several callers overlap", async () => {
    let metas = 0;
    let batchGets = 0;
    vi.stubGlobal("fetch", async (url: string) => {
      const target = String(url);
      if (target.includes("fields=")) {
        metas += 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return Response.json(metaBody());
      }
      if (target.includes("values:batchGet")) {
        batchGets += 1;
        expect(target).toContain("purchases");
        expect(target).toContain("purchase_lines");
        expect(target).not.toContain("quotes_and_bills");
        await new Promise((resolve) => setTimeout(resolve, 20));
        const purchaseRow = PURCHASE_HEADERS.map((header) => {
          if (header === "created_by") return "user-a";
          if (header === "source_doc_id") return "doc-1";
          if (header === "scope") return PURCHASE_SCOPE_WHOLE;
          return "";
        });
        return Response.json({
          valueRanges: [{ values: [[...PURCHASE_HEADERS], purchaseRow] }, { values: [[...PURCHASE_LINE_HEADERS]] }],
        });
      }
      return new Response("unexpected", { status: 500 });
    });

    const [first, second] = await Promise.all([
      listPurchasePresence("purchase-token", "purchase-sheet-light", "user-a"),
      listPurchasePresence("purchase-token", "purchase-sheet-light", "user-a"),
    ]);
    expect(first.purchasedSourceDocIds).toEqual(["doc-1"]);
    expect(second.purchasedSourceDocIds).toEqual(["doc-1"]);
    expect(first.purchasedItemIdsByDoc["doc-1"]).toEqual([]);
    expect(metas).toBe(1);
    expect(batchGets).toBe(1);
  });
});
