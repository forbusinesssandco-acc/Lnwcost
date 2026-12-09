import { describe, expect, it } from "vitest";
import { issuedDocConvertTargets } from "@/lib/po/issued-doc-chain";

describe("issuedDocConvertTargets", () => {
  it("offers invoice, billing and tax invoice after PQT", () => {
    const targets = issuedDocConvertTargets("pqt");
    expect(targets.map((t) => t.targetKind)).toEqual(["ivi", "bn", "inv"]);
  });

  it("returns empty for PO", () => {
    expect(issuedDocConvertTargets("po")).toEqual([]);
  });

  it("offers delivery note and receipt after tax invoice", () => {
    expect(issuedDocConvertTargets("inv").map((t) => t.targetKind)).toEqual(["dn", "rcpt"]);
  });
});