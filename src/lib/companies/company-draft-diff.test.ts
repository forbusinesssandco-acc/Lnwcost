import { describe, expect, it } from "vitest";
import { emptyCompany } from "@/lib/companies/store";
import { defaultCompanyDocNumberRules } from "@/lib/po/doc-number-rules";
import { diffCompanyDraft, snapshotFromCompany } from "@/lib/companies/company-draft-diff";

describe("diffCompanyDraft", () => {
  it("lists trimmed text field changes", () => {
    const base = emptyCompany();
    base.legalName = "เดิม";
    const baseline = snapshotFromCompany(base);
    const current = snapshotFromCompany({ ...base, legalName: " ใหม่ " });
    const changes = diffCompanyDraft(baseline, current);
    expect(changes).toEqual([{ label: "ชื่อบริษัท", from: "เดิม", to: "ใหม่" }]);
  });

  it("detects doc number rule edits", () => {
    const base = emptyCompany();
    const baseline = snapshotFromCompany(base);
    const rules = defaultCompanyDocNumberRules();
    rules.po = { ...rules.po, prefix: "PX2" };
    const current = snapshotFromCompany({ ...base, docNumberRules: rules });
    const changes = diffCompanyDraft(baseline, current);
    expect(changes.some((row) => row.label.includes("ใบสั่งซื้อ"))).toBe(true);
    expect(changes.find((row) => row.label.includes("ใบสั่งซื้อ"))?.to).toContain("PX2");
  });

  it("skips doc number rules in form scope", () => {
    const base = emptyCompany();
    const baseline = snapshotFromCompany(base);
    const rules = defaultCompanyDocNumberRules();
    rules.po = { ...rules.po, prefix: "PX2" };
    const current = snapshotFromCompany({ ...base, docNumberRules: rules });
    expect(diffCompanyDraft(baseline, current, "form")).toEqual([]);
  });
});