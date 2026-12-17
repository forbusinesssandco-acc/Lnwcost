import { describe, expect, it } from "vitest";
import { catalogItemsExcludingOnLines, newPoLine, poLaunchLineMatchesCatalogItem } from "@/lib/po/po-launch-line";
import type { PoCatalogItem } from "@/lib/sheets/google";

const bush: PoCatalogItem = {
  name: "Bush 25.2-35-21",
  unit: "ชิ้น",
  unitPrice: "450.00",
  supplierId: "s1",
  supplierName: "หจก.สหรุ่งเรืองวิศวกรรม",
  spec: "SS400 Dia35x21",
};

describe("catalogItemsExcludingOnLines", () => {
  it("drops catalog rows that already match a line", () => {
    const line = newPoLine({
      description: "Bush 25.2-35-21",
      itemDetail: "SS400 Dia35x21",
      unit: "ชิ้น",
      unitPrice: "450.00",
    });
    expect(poLaunchLineMatchesCatalogItem(line, bush)).toBe(true);
    expect(catalogItemsExcludingOnLines([bush], [line])).toEqual([]);
    expect(catalogItemsExcludingOnLines([bush], [])).toEqual([bush]);
  });
});