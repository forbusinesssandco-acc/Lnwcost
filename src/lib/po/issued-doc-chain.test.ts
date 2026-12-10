import { describe, expect, it } from "vitest";
import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import { issuedDocConvertTargets } from "@/lib/po/issued-doc-chain";

describe("issuedDocConvertTargets", () => {
  it("offers every other kind and never the source", () => {
    for (const kind of ISSUED_DOC_KINDS) {
      const targets = issuedDocConvertTargets(kind).map((target) => target.targetKind);
      expect(targets).not.toContain(kind);
      expect(targets).toEqual(ISSUED_DOC_KINDS.filter((item) => item !== kind));
    }
  });

  it("returns empty for an unknown kind", () => {
    expect(issuedDocConvertTargets("")).toEqual([]);
    expect(issuedDocConvertTargets("other")).toEqual([]);
  });
});
