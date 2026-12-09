import { describe, expect, it } from "vitest";
import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import { SALES_DOC_EDITOR } from "@/lib/po/sales-doc-mode";
import { allocateCompanyDocNumber } from "@/lib/companies/issued-numbers";
import { emptyCompany } from "@/lib/companies/store";
import {
  defaultCompanyDocNumberRules,
  formatDocNumberFromRule,
  nextDocSequenceFromRule,
  withDefaultDocNumberRules,
} from "@/lib/po/doc-number-rules";

describe("ISSUED_DOC_KINDS ↔ sales doc editor", () => {
  it("every issued kind has an editor mode and vice versa", () => {
    const fromEditor = new Set(Object.values(SALES_DOC_EDITOR).map((mode) => mode.issuedDocKind));
    expect(fromEditor.size).toBe(ISSUED_DOC_KINDS.length);
    for (const kind of ISSUED_DOC_KINDS) expect(fromEditor.has(kind)).toBe(true);
  });
});

describe("per-kind doc number rules", () => {
  it("formats each tab with its own rule", () => {
    const base = defaultCompanyDocNumberRules();
    const rules = withDefaultDocNumberRules({
      po: { ...base.po, prefix: "PX", formula: "[PREFIX][BEYY][MM][DD]-[SEQ]", seqPad: 3, seqReset: "day" },
      pqt: { ...base.pqt, prefix: "Q", formula: "[PREFIX][SEQ]", seqPad: 2, seqReset: "day" },
      inv: { ...base.inv, formula: "[PREFIX][YYYY][MM]-[SEQ]", seqPad: 2, seqReset: "day" },
      ivi: { ...base.ivi, formula: "[PREFIX][YYYY][MM]-[SEQ]", seqPad: 2, seqReset: "day" },
      bn: { ...base.bn, prefix: "BL", formula: "[PREFIX][SEQ]", seqPad: 4, seqReset: "day" },
      rcpt: { ...base.rcpt, prefix: "RF", formula: "[PREFIX]-[YYYY][MM]-[SEQ]", seqPad: 2, seqReset: "day" },
    });
    const iso = "2026-12-02";
    expect(formatDocNumberFromRule(rules.po, iso, 7)).toBe("PX691202-007");
    expect(formatDocNumberFromRule(rules.pqt, iso, 2)).toBe("Q02");
    expect(formatDocNumberFromRule(rules.inv, iso, 4)).toBe("IN202612-04");
    expect(formatDocNumberFromRule(rules.ivi, iso, 4)).toBe("IV202612-04");
    expect(formatDocNumberFromRule(rules.bn, iso, 1)).toBe("BL0001");
    expect(formatDocNumberFromRule(rules.rcpt, iso, 1)).toBe("RF-202612-01");
  });

  it("sequence heads do not bleed across kinds", () => {
    const poRule = defaultCompanyDocNumberRules().po;
    expect(nextDocSequenceFromRule(poRule, ["RF-202612-01", "IN-202612-99"], "2026-12-02")).toBe(1);
  });

  it("allocateCompanyDocNumber uses company rules for the requested kind", () => {
    const company = {
      ...emptyCompany(),
      docNumberRules: withDefaultDocNumberRules({
        rcpt: {
          ...defaultCompanyDocNumberRules().rcpt,
          prefix: "RF",
          formula: "[PREFIX]-[YYYY][MM]-[SEQ]",
          seqPad: 2,
          seqReset: "day",
        },
      }),
    };
    expect(allocateCompanyDocNumber(company, "rcpt", [], "2026-12-02")).toBe("RF-202612-01");
    expect(allocateCompanyDocNumber(company, "po", [], "2026-12-02")).toMatch(/^PO/);
  });
});