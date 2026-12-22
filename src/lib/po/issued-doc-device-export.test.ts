import { describe, expect, it } from "vitest";
import { issuedDocPngFileNames } from "@/lib/po/pdf";

describe("issuedDocPngFileNames", () => {
  it("names single- and multi-page exports", () => {
    expect(issuedDocPngFileNames("PO691222-03", 1)).toEqual(["PO691222-03.png"]);
    expect(issuedDocPngFileNames("PO691222-03", 2)).toEqual(["PO691222-03-p1.png", "PO691222-03-p2.png"]);
  });
});