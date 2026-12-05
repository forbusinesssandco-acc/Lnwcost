import { describe, expect, it } from "vitest";
import {
  lineItemDisplayParts,
  lineItemPricingChipItems,
  lineItemPricingFromText,
} from "@/components/ui";

describe("lineItemDisplayParts", () => {
  it("uses spec as the second line when present", () => {
    expect(lineItemDisplayParts("Shaft", "30x240 SS400")).toEqual({
      primary: "Shaft",
      secondary: "30x240 SS400",
    });
  });

  it("splits embedded newlines in the name", () => {
    expect(lineItemDisplayParts("Bush 25.2-35\nDia 71")).toEqual({
      primary: "Bush 25.2-35",
      secondary: "Dia 71",
    });
  });

  it("keeps a single-line name without a secondary", () => {
    expect(lineItemDisplayParts("Shaft 30x240", "")).toEqual({
      primary: "Shaft 30x240",
      secondary: "",
    });
  });
});

describe("lineItemPricingFromText", () => {
  it("parses colon-separated pricing blobs", () => {
    expect(
      lineItemPricingFromText("หน่วย: Set · ราคา/หน่วย: 151,091.0800 · ส่วนลด: 0.00 · รวม: 151,091.08"),
    ).toEqual({
      unit: "Set",
      unitPrice: "151,091.0800",
      discount: "0.00",
      total: "151,091.08",
    });
  });

  it("parses space-separated po-style labels", () => {
    expect(lineItemPricingFromText("หน่วย ชุด · ราคา/หน่วย 100 · ส่วนลด 0 · รวม 100")).toEqual({
      unit: "ชุด",
      unitPrice: "100",
      discount: "0",
      total: "100",
    });
  });

  it("returns null for unstructured spec", () => {
    expect(lineItemPricingFromText("30x240 SS400")).toBeNull();
  });
});

describe("lineItemPricingChipItems", () => {
  it("needs at least two fields", () => {
    expect(lineItemPricingChipItems({ unit: "ชิ้น" })).toEqual([]);
    expect(
      lineItemPricingChipItems({ unit: "ชิ้น", unitPrice: "10", total: "100" }).map((item) => item.label),
    ).toEqual(["หน่วย", "ราคา/หน่วย", "รวม"]);
  });

  it("hides placeholder unit when document did not specify", () => {
    expect(
      lineItemPricingChipItems({ unit: "หน่วย", unitPrice: "1,150", total: "2,300" }).map((item) => item.label),
    ).toEqual(["ราคา/หน่วย", "รวม"]);
  });

  it("formats chip amounts with commas and two decimals", () => {
    expect(lineItemPricingChipItems({ unit: "ชุด", unitPrice: "151091.0800", total: "100" })).toEqual([
      { label: "หน่วย", value: "ชุด" },
      { label: "ราคา/หน่วย", value: "151,091.08" },
      { label: "รวม", value: "100.00" },
    ]);
  });
});