import { afterEach, describe, expect, it, vi } from "vitest";

const googleFetch = vi.fn();

vi.mock("@/lib/sheets/google-sheets-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/sheets/google-sheets-client")>();
  return { ...actual, googleFetch: (...args: unknown[]) => googleFetch(...args) };
});

describe("findKindSpreadsheet", () => {
  afterEach(() => {
    googleFetch.mockReset();
  });

  it("searches only spreadsheets the signed-in account owns", async () => {
    googleFetch.mockImplementation(async (_token: string, url: string) => {
      const href = decodeURIComponent(String(url));
      if (href.includes("appProperties")) return { files: [] };
      if (href.includes("name=")) return { files: [{ id: "owned-sheet-id-123456" }] };
      return {};
    });
    const { findKindSpreadsheet } = await import("@/lib/sheets/google-workbook-core");
    await expect(findKindSpreadsheet("token", "po")).resolves.toBe("owned-sheet-id-123456");
    const queries = googleFetch.mock.calls.map((call) => decodeURIComponent(String(call[1])).replace(/\+/g, " "));
    expect(queries.some((url) => url.includes("'me' in owners"))).toBe(true);
    expect(queries.filter((url) => url.includes("name=")).every((url) => url.includes("'me' in owners"))).toBe(true);
  });
});
