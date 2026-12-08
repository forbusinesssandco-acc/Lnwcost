import { describe, expect, it } from "vitest";
import { ISSUED_DOC_FORMAT_PREVIEW_LAYOUT_REV } from "@/lib/po/issued-doc-format-preview";
import {
  issuedFormatPreviewRecordId,
  shouldEvictIssuedFormatPreviewRecord,
} from "@/lib/po/issued-doc-format-preview-store";

describe("issuedFormatPreviewRecordId", () => {
  it("strips page suffix from thumbnail cache keys", () => {
    const base = "co:po:standard:rev1";
    expect(issuedFormatPreviewRecordId(`${base}:p1`)).toBe(base);
    expect(issuedFormatPreviewRecordId(base)).toBe(base);
  });
});

describe("shouldEvictIssuedFormatPreviewRecord", () => {
  const current = { id: "keep", layoutRev: ISSUED_DOC_FORMAT_PREVIEW_LAYOUT_REV };

  it("evicts stale layout revisions", () => {
    expect(shouldEvictIssuedFormatPreviewRecord({ id: "old", layoutRev: "sunset" }, new Set(["keep"]))).toBe(true);
  });

  it("keeps current rows in retain set and drops other current revisions", () => {
    const retain = new Set(["keep"]);
    expect(shouldEvictIssuedFormatPreviewRecord(current, retain)).toBe(false);
    expect(shouldEvictIssuedFormatPreviewRecord({ id: "stale-rev", layoutRev: ISSUED_DOC_FORMAT_PREVIEW_LAYOUT_REV }, retain)).toBe(
      true,
    );
  });
});