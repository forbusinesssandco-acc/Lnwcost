import { describe, expect, it } from "vitest";
import { SHEET_DATA_URL_MAX_CHARS, promptPayQrForSheet } from "@/lib/companies/blob-data-url";

describe("promptPayQrForSheet", () => {
  it("uses sheet cell char limit under Google 50k cap", () => {
    expect(SHEET_DATA_URL_MAX_CHARS).toBeLessThanOrEqual(49_000);
  });

  it("returns empty when blob is missing", async () => {
    expect(await promptPayQrForSheet(undefined)).toBe("");
  });
});