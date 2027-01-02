import { describe, expect, it } from "vitest";
import { splitCatalogPartyNameAndBranch } from "@/lib/parties/party-catalog-name";
import { HQ_BRANCH, HQ_BRANCH_CODE } from "@/lib/party-branch";

describe("splitCatalogPartyNameAndBranch", () => {
  it("drops OCR sara before บริษัท and branch in parentheses", () => {
    const raw = "า บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่นส์ จำกัด (สำนักงานใหญ่)";
    const split = splitCatalogPartyNameAndBranch(raw);
    expect(split.name).toBe("บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่นส์ จำกัด");
    expect(split.branch).toBe(HQ_BRANCH);
    expect(split.branchCode).toBe(HQ_BRANCH_CODE);
  });

  it("strips a glued tax-id tail after the company name", () => {
    const raw =
      "บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่นส์ จำกัด (สำนักงานใหญ่) เลขประจำดัวผู้เสียภาษี 0105569018211";
    expect(splitCatalogPartyNameAndBranch(raw).name).toBe("บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่นส์ จำกัด");
  });
});