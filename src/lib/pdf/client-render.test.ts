import { describe, expect, it } from "vitest";
import { bundledSupplierSlot } from "@/lib/pdf/client-render";

const hash = "a".repeat(64);

describe("bundledSupplierSlot", () => {
  it("reads the supplier index from a bundled queue id", () => {
    expect(bundledSupplierSlot(`acct:${hash}:0`)).toBe(0);
    expect(bundledSupplierSlot(`acct:${hash}:2`)).toBe(2);
  });

  it("ignores a single-document queue id", () => {
    expect(bundledSupplierSlot(`acct:${hash}`)).toBeNull();
    expect(bundledSupplierSlot(undefined)).toBeNull();
  });
});
