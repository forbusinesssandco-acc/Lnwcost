import { describe, expect, it } from "vitest";
import {
  catalogItemPickerGroups,
  catalogItemsExcludingOnLines,
  newPoLine,
  poLaunchLineMatchesCatalogItem,
  usablePoLaunchLineCount,
} from "@/lib/po/po-launch-line";
import type { PoCatalogItem } from "@/lib/sheets/google";

const bush: PoCatalogItem = {
  name: "Bush 25.2-35-21",
  unit: "ชิ้น",
  unitPrice: "450.00",
  supplierId: "s1",
  supplierName: "หจก.สหรุ่งเรืองวิศวกรรม",
  spec: "SS400 Dia35x21",
};

describe("usablePoLaunchLineCount", () => {
  it("counts lines with a name and a quantity", () => {
    expect(
      usablePoLaunchLineCount([
        newPoLine({ description: "  ", quantity: "2" }),
        newPoLine({ description: "น็อต", quantity: "0" }),
        newPoLine({ description: "น็อต", quantity: "1" }),
      ]),
    ).toBe(1);
  });
});

describe("catalogItemPickerGroups", () => {
  const other: PoCatalogItem = { ...bush, name: "อื่น", supplierName: "ร้านอื่น" };

  it("groups by the named supplier, the sheet, or a locked supplier", () => {
    expect(catalogItemPickerGroups([], "ร้าน")).toBeUndefined();
    const sheet = catalogItemPickerGroups([bush, other], "");
    const named = catalogItemPickerGroups([bush, other], "หจก.สหรุ่งเรืองวิศวกรรม");
    expect(sheet?.map((group) => group.label)).toEqual(["จากชีต"]);
    expect(named?.map((group) => group.options)).toEqual([[bush], [other]]);
    expect(catalogItemPickerGroups([bush], "ร้าน", true)).toEqual([{ label: "ของซัพพลายเออร์นี้", options: [bush] }]);
  });
});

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