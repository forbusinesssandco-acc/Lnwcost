import { describe, expect, it } from "vitest";
import { billDiscountForIssuedLines } from "@/lib/home-import/launch-from-quote";

describe("billDiscountForIssuedLines", () => {
  it("keeps the amount when every source line is still on the document", () => {
    expect(billDiscountForIssuedLines("500", ["a", "b"], ["a", "b"])).toBe("500");
  });

  it("drops the amount when a source line is missing", () => {
    expect(billDiscountForIssuedLines("500", ["a", "b"], ["a"])).toBe("0");
  });

  it("passes through when there is no quote source list", () => {
    expect(billDiscountForIssuedLines("120", undefined, ["x"])).toBe("120");
  });
});