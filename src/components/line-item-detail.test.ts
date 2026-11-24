import { describe, expect, it } from "vitest";
import { lineItemDisplayParts } from "@/components/ui";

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