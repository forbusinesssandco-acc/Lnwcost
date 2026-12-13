import { describe, expect, it } from "vitest";
import { SHEET_DATA_URL_MAX_CHARS, isUsableImageBlob, promptPayQrForSheet } from "@/lib/companies/blob-data-url";

describe("isUsableImageBlob", () => {
  it("rejects empty blobs", () => {
    expect(isUsableImageBlob(new Blob())).toBe(false);
    expect(isUsableImageBlob(new Blob([new Uint8Array([1])]))).toBe(true);
  });
});

describe("promptPayQrForSheet", () => {
  it("uses sheet cell char limit under Google 50k cap", () => {
    expect(SHEET_DATA_URL_MAX_CHARS).toBeLessThanOrEqual(49_000);
  });

  it("returns empty when blob is missing", async () => {
    expect(await promptPayQrForSheet(undefined)).toBe("");
  });
});