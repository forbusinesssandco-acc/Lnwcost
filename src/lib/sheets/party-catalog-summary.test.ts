import { expect, it } from "vitest";
import { describePartyRowFills } from "@/lib/sheets/party-catalog-summary";

it("describes blank-to-value supplier field fills", () => {
  expect(
    describePartyRowFills(
      { branch: "", branch_code: "" },
      { branch: "สำนักงานใหญ่", branch_code: "00000" },
    ),
  ).toEqual(["สาขา — → สำนักงานใหญ่", "รหัสสาขา — → 00000"]);
});