import { describe, expect, it } from "vitest";
import {
  HQ_BRANCH,
  HQ_BRANCH_CODE,
  branchFieldsForForm,
  branchFormatWarning,
  branchInputDisplay,
  branchInputToStored,
  formatBranchDisplay,
  padBranchCode,
  parseBranchFromText,
  parseListedVendorOffices,
  storedBranchCode,
} from "@/lib/party-branch";
import { partyIdFromNameAndBranch } from "@/lib/sheets/ids";

describe("party-branch", () => {
  it("pads branch codes to 5 digits", () => {
    expect(padBranchCode("1")).toBe("00001");
    expect(padBranchCode("00000")).toBe(HQ_BRANCH_CODE);
  });

  it("fills HQ branch code for form display", () => {
    expect(branchFieldsForForm(HQ_BRANCH, "")).toEqual({ branch: HQ_BRANCH, branchCode: HQ_BRANCH_CODE });
  });

  it("strips สาขา prefix for form input display", () => {
    expect(branchInputDisplay("สาขาขอนแก่น")).toBe("ขอนแก่น");
    expect(branchInputDisplay("สาขาที่ 00001")).toBe("ที่ 00001");
    expect(branchInputToStored("ขอนแก่น")).toBe("สาขาขอนแก่น");
    expect(branchInputToStored("ที่ 00001")).toBe("สาขาที่ 00001");
  });

  it("stores HQ with a blank code as 00000", () => {
    expect(storedBranchCode(HQ_BRANCH, "")).toBe(HQ_BRANCH_CODE);
    expect(storedBranchCode("สาขาที่ 1", "1")).toBe("00001");
    expect(storedBranchCode("", "")).toBe("");
  });

  it("treats missing branch fields as empty", () => {
    expect(formatBranchDisplay({ branch: HQ_BRANCH })).toBe(HQ_BRANCH);
    expect(formatBranchDisplay(undefined)).toBe("");
  });

  it("formats HQ and numbered branches", () => {
    expect(formatBranchDisplay({ branch: HQ_BRANCH, branchCode: HQ_BRANCH_CODE })).toBe(HQ_BRANCH);
    expect(formatBranchDisplay({ branch: "สาขาที่ 00001 ลาดกระบัง", branchCode: "00001" })).toBe(
      "สาขาที่ 00001 ลาดกระบัง",
    );
  });

  it("warns on bare สำนักงาน and allows empty", () => {
    expect(branchFormatWarning("")).toBe("");
    expect(branchFormatWarning(HQ_BRANCH)).toBe("");
    expect(branchFormatWarning("สาขาที่ 00001")).toBe("");
    expect(branchFormatWarning("สำนักงาน")).not.toBe("");
  });

  it("does not treat bare สำนักงาน as HQ", () => {
    expect(parseBranchFromText("บริษัท ทดสอบ จำกัด สำนักงาน").branch).toBe("");
    expect(parseBranchFromText("บริษัท ทดสอบ จำกัด (สำนักงานใหญ่)").branch).toBe(HQ_BRANCH);
    expect(parseBranchFromText("สาขาที่ 1 ลาดกระบัง").branchCode).toBe("00001");
  });

  it("lists multiple named offices from vendor header lines", () => {
    const sample =
      "สำนักงานใหญ่ 29/45 ม.9 ต.คลองสาม อ.คลองหลวง จ.ปทุมธานี 12120\n" +
      "สำนักงานศาลายา 46 ม.6 ต.บางกระทึก อ.สามพราน จ.นครปฐม 73210\n" +
      "สำนักงานเชียงใหม่ 498 ถ.เชียงใหม่ - ลำปาง ต.ท่าศาลา อ.เมืองเชียงใหม่ จ.เชียงใหม่ 50000";
    const offices = parseListedVendorOffices(sample);
    expect(offices).toHaveLength(3);
    expect(offices[0]).toMatchObject({ branch: HQ_BRANCH, branchCode: HQ_BRANCH_CODE });
    expect(offices[1]!.branch).toBe("สาขาศาลายา");
    expect(offices[2]!.branch).toBe("สาขาเชียงใหม่");
    expect(offices[1]!.branchCode).toBe("");
  });

  it("changes party id when branch changes", () => {
    expect(partyIdFromNameAndBranch("ร้านเอ", HQ_BRANCH, HQ_BRANCH_CODE)).not.toBe(
      partyIdFromNameAndBranch("ร้านเอ", "สาขาที่ 00001", "00001"),
    );
  });
});
