import { describe, expect, it } from "vitest";
import { lineItemDisplayFromParts, purchaseLineDescription } from "@/lib/line-item-display";

describe("lineItemDisplayFromParts", () => {
  it("mirrors Swift quote layout: title with code, then repeated description line", () => {
    expect(purchaseLineDescription("ESD RUBBER MAT 900*1300*2mm", "P03221", "ESD RUBBER MAT 900*1300*2mm")).toBe(
      "ESD RUBBER MAT 900*1300*2mm (P03221)\nESD RUBBER MAT 900*1300*2mm",
    );
  });

  it("puts item code on line 1 when the doc lists code before description", () => {
    expect(
      lineItemDisplayFromParts("MOTOR AC 3 PHASE OUTPUT 90W", "5IK90GE-SW2T", ""),
    ).toEqual({
      primary: "5IK90GE-SW2T",
      secondary: "MOTOR AC 3 PHASE OUTPUT 90W",
    });
    expect(purchaseLineDescription("MOTOR AC 3 PHASE OUTPUT 90W", "5IK90GE-SW2T", "")).toBe(
      "5IK90GE-SW2T\nMOTOR AC 3 PHASE OUTPUT 90W",
    );
  });

  it("keeps Thai title first when prose is short", () => {
    expect(purchaseLineDescription("Shaft", "SH-01", "30x240 SS400")).toBe(
      "Shaft\nSH-01\n30x240 SS400",
    );
  });
});