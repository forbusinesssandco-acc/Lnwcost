import { describe, expect, it } from "vitest";
import {
  partyColumnExtentWithFooter,
  partyFooterBaselineAfterStack,
  partyFooterClearsStackInk,
  partyStackLastValueBaseline,
} from "@/lib/po/pdf";

describe("party footer spacing", () => {
  const singleEmailRow = [{ lines: ["support.ab9@gmail.com"], height: 13 }];

  it("uses the next stack value slot, not a tight gap from the last baseline", () => {
    const top = 800;
    const lastBaseline = partyStackLastValueBaseline(singleEmailRow, top);
    const footerBaseline = partyFooterBaselineAfterStack(singleEmailRow, top);
    expect(footerBaseline).toBeLessThan(lastBaseline - 20);
    expect(footerBaseline).toBe(top - 13 - 25);
  });

  it("clears ink from the last stacked value", () => {
    expect(partyFooterClearsStackInk(singleEmailRow, 800)).toBe(true);
  });

  it("reserves the footer slot below the stack for party box height", () => {
    const singlePhoneRow = [{ height: 13 }];
    expect(partyColumnExtentWithFooter(singlePhoneRow, 1)).toBe(13 + 25 + 13);
  });
});