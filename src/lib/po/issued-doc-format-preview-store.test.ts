import { describe, expect, it } from "vitest";
import { issuedFormatPreviewRecordId } from "@/lib/po/issued-doc-format-preview-store";

describe("issuedFormatPreviewRecordId", () => {
  it("strips page suffix from thumbnail cache keys", () => {
    const base = "co:po:standard:rev1";
    expect(issuedFormatPreviewRecordId(`${base}:p1`)).toBe(base);
    expect(issuedFormatPreviewRecordId(base)).toBe(base);
  });
});