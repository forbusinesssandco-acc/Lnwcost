import { describe, expect, it } from "vitest";
import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import {
  companyIssuerNameForKind,
  resolveIssuerNameForDocument,
  defaultCompanyDocNumberRules,
  defaultDocNumberRule,
  formatDocNumberFromRule,
  formulaTokenSpans,
  nextDocSequenceFromRule,
  parseCompanyDocNumberRulesJson,
  validateCompanyDocNumberRules,
  withDefaultDocNumberRules,
} from "@/lib/po/doc-number-rules";

describe("defaultCompanyDocNumberRules", () => {
  it("has one rule per issued doc kind", () => {
    const rules = defaultCompanyDocNumberRules();
    expect(validateCompanyDocNumberRules(rules)).toBeNull();
    for (const kind of ISSUED_DOC_KINDS) {
      expect(rules[kind]).toEqual(expect.objectContaining({ seqReset: "day" }));
    }
  });
});

describe("formulaTokenSpans", () => {
  it("finds bracket and brace tokens", () => {
    const spans = formulaTokenSpans("[PREFIX]-[MM]{SEQ}");
    expect(spans.map((s) => s.end - s.start)).toEqual([8, 4, 5]);
  });
});

describe("formatDocNumberFromRule", () => {
  it("matches built-in PO layout", () => {
    const rule = defaultDocNumberRule("po");
    expect(formatDocNumberFromRule(rule, "2026-11-20", 1)).toBe("PO691120-01");
  });

  it("matches built-in billing layout", () => {
    const rule = defaultDocNumberRule("inv");
    expect(formatDocNumberFromRule(rule, "2026-11-26", 4)).toBe("IN-202611-04");
  });

  it("accepts bracket tokens like curly braces", () => {
    const rule = { ...defaultDocNumberRule("po"), formula: "[PREFIX]-[BEYY][MM][DD]-[SEQ]" };
    expect(formatDocNumberFromRule(rule, "2026-11-20", 1)).toBe("PO-691120-01");
    expect(formatDocNumberFromRule({ ...rule, formula: "{PREFIX}{BEYY}{MM}{DD}-{SEQ}" }, "2026-11-20", 1)).toBe(
      "PO691120-01",
    );
  });

  it("expands Buddhist era year tokens", () => {
    const rule = { ...defaultDocNumberRule("po"), formula: "[BEYYYY]-[SEQ]" };
    expect(formatDocNumberFromRule(rule, "2026-11-20", 1)).toBe("2569-01");
  });

  it("keeps literal symbols and mixed-case tokens", () => {
    const rule = { ...defaultDocNumberRule("po"), formula: "INV/[prefix]_{mm}#[seq]" };
    expect(formatDocNumberFromRule(rule, "2026-11-20", 3)).toBe("INV/PO_11#03");
  });
});

describe("nextDocSequenceFromRule", () => {
  it("ignores numbers that do not match the head", () => {
    const rule = defaultDocNumberRule("po");
    expect(nextDocSequenceFromRule(rule, ["INV-202611-99"], "2026-11-24")).toBe(1);
  });

  it("counts same-day PO numbers", () => {
    const rule = defaultDocNumberRule("po");
    expect(nextDocSequenceFromRule(rule, ["PO691124-01", "PO691124-05"], "2026-11-24")).toBe(6);
  });

  it("honors legacy PQT heads", () => {
    const rule = defaultDocNumberRule("pqt");
    expect(nextDocSequenceFromRule(rule, ["PQT-261124-01", "PQT691124-02"], "2026-11-24")).toBe(3);
  });

  it("applies floor and one-shot", () => {
    const rule = {
      ...defaultDocNumberRule("po"),
      seqFloorByDate: { "2026-11-24": 10 },
      nextSeqOnce: { date: "2026-11-24", value: 12 },
    };
    expect(nextDocSequenceFromRule(rule, [], "2026-11-24")).toBe(12);
  });
});

describe("parseCompanyDocNumberRulesJson", () => {
  it("merges partial JSON with defaults", () => {
    const rules = parseCompanyDocNumberRulesJson(JSON.stringify({ po: { prefix: "PX", formula: "PX-{SEQ}", seqPad: 3, seqReset: "day" } }));
    expect(rules?.po.prefix).toBe("PX");
    expect(rules?.pqt.prefix).toBe("PQT");
  });
});

describe("companyIssuerNameForKind", () => {
  it("uses per-kind name when set", () => {
    const rules = withDefaultDocNumberRules();
    rules.po = { ...rules.po, issuerName: "วรัญญา" };
    rules.pqt = { ...rules.pqt, issuerName: "ปุณฑริกา" };
    const company = { buyerName: "ค่าหลัก", docNumberRules: rules };
    expect(companyIssuerNameForKind(company, "po")).toBe("วรัญญา");
    expect(companyIssuerNameForKind(company, "pqt")).toBe("ปุณฑริกา");
    expect(companyIssuerNameForKind(company, "inv")).toBe("ค่าหลัก");
  });
});

describe("resolveIssuerNameForDocument", () => {
  it("per-kind name overrides launch and global buyerName", () => {
    const rules = withDefaultDocNumberRules();
    rules.po = { ...rules.po, issuerName: "วรัญญา" };
    const company = { buyerName: "ค่าหลัก", docNumberRules: rules };
    expect(resolveIssuerNameForDocument(company, "po", "ค่าหลัก")).toBe("วรัญญา");
    expect(resolveIssuerNameForDocument(company, "inv", "จาก launch")).toBe("จาก launch");
    expect(resolveIssuerNameForDocument(company, "inv")).toBe("ค่าหลัก");
  });
});