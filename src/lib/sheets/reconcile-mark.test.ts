import { describe, expect, it } from "vitest";
import { RECONCILE_MARK_KEY, RECONCILE_MARK_VALUE, reconcileMarkIsCurrent } from "@/lib/sheets/reconcile-mark";

describe("reconcileMarkIsCurrent", () => {
  it("accepts only the current mark", () => {
    expect(reconcileMarkIsCurrent({ [RECONCILE_MARK_KEY]: RECONCILE_MARK_VALUE })).toBe(true);
    expect(reconcileMarkIsCurrent({ [RECONCILE_MARK_KEY]: "0" })).toBe(false);
    expect(reconcileMarkIsCurrent(undefined)).toBe(false);
  });
});
