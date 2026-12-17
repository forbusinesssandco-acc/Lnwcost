import { describe, expect, it } from "vitest";
import { fieldAriaDescribedBy } from "@/lib/field-inline-validation";

describe("fieldAriaDescribedBy", () => {
  it("joins ids and drops empties", () => {
    expect(fieldAriaDescribedBy("a", undefined, "b", false)).toBe("a b");
    expect(fieldAriaDescribedBy()).toBeUndefined();
    expect(fieldAriaDescribedBy("", undefined)).toBeUndefined();
  });
});