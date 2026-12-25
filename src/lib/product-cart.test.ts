import { describe, expect, it, beforeEach, vi } from "vitest";
import {
  addProductToCart,
  changeProductCartQuantity,
  formatProductCartBaht,
  productCartGrandTotal,
  productCartTotalQuantity,
  readProductCart,
  writeProductCart,
  clearProductCart,
} from "@/lib/product-cart";

const session = new Map<string, string>();

vi.stubGlobal("sessionStorage", {
  getItem: (key: string) => session.get(key) ?? null,
  setItem: (key: string, value: string) => {
    session.set(key, value);
  },
  removeItem: (key: string) => {
    session.delete(key);
  },
  clear: () => session.clear(),
  key: () => null,
  length: 0,
});

const account = "acct-test";
const row = {
  productKey: "mk:1",
  itemName: "น็อต",
  spec: "",
  standardUnit: "ตัว",
  effectiveUnitPrice: "10",
  supplierName: "A",
  recordedAt: "2025-01-01",
};

describe("product cart", () => {
  beforeEach(() => {
    session.clear();
    clearProductCart(account);
  });

  it("merges quantity on duplicate add", () => {
    addProductToCart(account, row);
    addProductToCart(account, row);
    const lines = readProductCart(account);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.quantity).toBe(2);
    expect(productCartTotalQuantity(lines)).toBe(2);
  });

  it("round-trips session storage", () => {
    writeProductCart(account, [{ ...row, quantity: 3 }]);
    expect(readProductCart(account)[0]?.quantity).toBe(3);
  });

  it("steps quantity with a floor of 1", () => {
    addProductToCart(account, row);
    changeProductCartQuantity(account, row.productKey, 2);
    expect(readProductCart(account)[0]?.quantity).toBe(3);
    changeProductCartQuantity(account, row.productKey, -10);
    expect(readProductCart(account)[0]?.quantity).toBe(1);
  });

  it("rounds display baht to 2 decimals", () => {
    expect(formatProductCartBaht("832.9996")).toBe("833.00");
    expect(formatProductCartBaht("10")).toBe("10.00");
  });

  it("sums grand total", () => {
    writeProductCart(account, [
      { ...row, quantity: 2 },
      { ...row, productKey: "mk:2", effectiveUnitPrice: "5", quantity: 1 },
    ]);
    const lines = readProductCart(account);
    expect(productCartGrandTotal(lines)).toBe("25.00");
  });
});