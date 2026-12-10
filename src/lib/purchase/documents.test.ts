import { describe, expect, it } from "vitest";
import { reservePoNumber } from "@/lib/purchase/documents";

describe("reservePoNumber", () => {
  it("increments daily sequence", () => {
    expect(reservePoNumber(["PO691125-01", "PO691125-03"], "2026-11-25")).toBe("PO691125-04");
  });
});