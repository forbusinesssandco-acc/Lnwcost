import { describe, expect, it } from "vitest";
import { issuedDocConvertTargets } from "@/lib/po/issued-doc-chain";

describe("issuedDocConvertTargets", () => {
  it("offers billing and tax invoice after PQT", () => {
    const targets = issuedDocConvertTargets("pqt");
    expect(targets.map((t) => t.targetKind)).toEqual(["bn", "inv"]);
  });

  it("returns empty for PO", () => {
    expect(issuedDocConvertTargets("po")).toEqual([]);
  });
});