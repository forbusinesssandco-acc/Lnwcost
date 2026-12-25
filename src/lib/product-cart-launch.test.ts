import { describe, expect, it } from "vitest";
import { buildPoLaunchFromProductCart } from "@/lib/product-cart-launch";

describe("buildPoLaunchFromProductCart", () => {
  it("fills lines and seller when one supplier", () => {
    const launch = buildPoLaunchFromProductCart("po", [
      {
        productKey: "a",
        itemName: "มอเตอร์",
        spec: "3HP",
        standardUnit: "ตัว",
        effectiveUnitPrice: "1000",
        supplierName: "ร้าน A",
        recordedAt: "2025-01-01",
        quantity: 2,
      },
    ]);
    expect(launch.sellerName).toBe("ร้าน A");
    expect(launch.lines).toHaveLength(1);
    expect(launch.lines[0]?.description).toBe("มอเตอร์");
    expect(launch.lines[0]?.quantity).toBe("2");
  });

  it("leaves seller empty when mixed suppliers", () => {
    const launch = buildPoLaunchFromProductCart("po", [
      {
        productKey: "a",
        itemName: "A",
        spec: "",
        standardUnit: "",
        effectiveUnitPrice: "",
        supplierName: "X",
        recordedAt: "",
        quantity: 1,
      },
      {
        productKey: "b",
        itemName: "B",
        spec: "",
        standardUnit: "",
        effectiveUnitPrice: "",
        supplierName: "Y",
        recordedAt: "",
        quantity: 1,
      },
    ]);
    expect(launch.sellerName).toBe("");
  });
});