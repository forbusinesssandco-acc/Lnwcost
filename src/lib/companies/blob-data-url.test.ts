import { describe, expect, it } from "vitest";
import {
  SHEET_DATA_URL_MAX_CHARS,
  dataUrlToBlob,
  isUsableImageBlob,
  keptCompanyImageBlob,
  promptPayQrForSheet,
} from "@/lib/companies/blob-data-url";

const TINY_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

describe("dataUrlToBlob", () => {
  it("decodes base64 data URLs without network fetch", async () => {
    const blob = await dataUrlToBlob(TINY_PNG_DATA_URL);
    expect(blob?.type).toBe("image/png");
    expect(blob?.size).toBeGreaterThan(0);
  });
});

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

describe("keptCompanyImageBlob", () => {
  const stored = new Blob([new Uint8Array([1])], { type: "image/png" });

  it("keeps stored logo when save payload omits blobs", () => {
    expect(keptCompanyImageBlob(undefined, stored)?.size).toBe(1);
  });

  it("replaces stored when a new usable blob is saved", () => {
    const incoming = new Blob([new Uint8Array([2, 2])], { type: "image/png" });
    expect(keptCompanyImageBlob(incoming, stored)?.size).toBe(2);
  });

  it("clears stored only on explicit null", () => {
    expect(keptCompanyImageBlob(null, stored)).toBeUndefined();
  });
});