import { describe, expect, it } from "vitest";
import { bundleLinkedSheetTitle, isRetiredBundleLinkedSheet } from "@/lib/linked-sheets";

describe("isRetiredBundleLinkedSheet", () => {
  it("drops legacy bundle file titles", () => {
    expect(isRetiredBundleLinkedSheet("ใบเสนอราคาคู่ค้า")).toBe(true);
    expect(isRetiredBundleLinkedSheet("บริษัท ทดสอบ — คู่ค้า")).toBe(true);
    expect(isRetiredBundleLinkedSheet("ฐานข้อมูลรวม")).toBe(false);
  });

  it("strips company prefix before matching", () => {
    expect(bundleLinkedSheetTitle("บริษัท เอ — ใบสั่งซื้อ")).toBe("ใบสั่งซื้อ");
  });
});