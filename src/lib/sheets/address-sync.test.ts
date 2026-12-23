import { expect, it } from "vitest";
import { TAB_NAMES } from "@/constants/sheets";
import { applySupplierRecords } from "./mutate";
import { buildSupplierSyncRow } from "./rows";

it("keeps structured supplier details on a phone-only update but clears them for a replacement address", () => {
  const grid = {
    headers: ["supplier_id", "supplier_name", "address_line1", "address_line2", "address_province", "phone"],
    rows: [["s1", "ABC", "เดิม", "", "เชียงใหม่", ""]],
  };
  const update = (sellerAddress: string) => applySupplierRecords({ [TAB_NAMES.suppliers]: grid }, [
    buildSupplierSyncRow({ supplierName: "ABC", sellerAddress, sellerPhone: "0812345678" }, { supplierId: "s1", now: "2026-12-23" }),
  ]);
  update("");
  expect(grid.rows[0]?.slice(2, 5)).toEqual(["เดิม", "", "เชียงใหม่"]);
  update("123 Main St, Singapore");
  expect(grid.rows[0]?.slice(2, 5)).toEqual(["123", "Main St, Singapore", ""]);
});
