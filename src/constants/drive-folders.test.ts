import { describe, expect, it } from "vitest";
import { supplierQuoteFolderTitle, SUPPLIER_QUOTE_DRIVE_KIND } from "@/constants/drive-folders";

describe("supplier quote drive folder", () => {
  it("uses supplier label in the default folder title", () => {
    expect(SUPPLIER_QUOTE_DRIVE_KIND).toBe("supplier_quote");
    expect(supplierQuoteFolderTitle()).toBe("ใบเสนอราคาซัพพลายเออร์");
  });
});