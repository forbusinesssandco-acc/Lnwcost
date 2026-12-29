import { describe, expect, it } from "vitest";
import { pairHeaders } from "@/lib/import/column-map";
import {
  destPairsNeedAsk,
  pairDestHeaders,
  planSupplierAppend,
} from "@/lib/import/supplier-sheet-merge";

describe("supplier-sheet-merge", () => {
  it("maps dest headers and appends only new supplier rows", () => {
    const headers = ["ชื่อร้าน", "เลขผู้เสียภาษี", "หมายเหตุภายใน"];
    const destPairs = pairDestHeaders(headers);
    expect(destPairsNeedAsk(destPairs)).toBe(true);
    const plan = planSupplierAppend({
      destHeaders: headers,
      destRows: [["ร้านเดิม", "1234567890123", "คงไว้"]],
      destPairs: destPairs.map((pair) =>
        pair.sourceHeader === "หมายเหตุภายใน" ? { ...pair, field: null } : pair,
      ),
      incoming: [
        { supplier_name: "ร้านเดิม", tax_id: "1234567890123", phone: "02" },
        { supplier_name: "ร้านใหม่", tax_id: "999", phone: "081" },
      ],
    });
    expect(plan.error).toBeUndefined();
    expect(plan.skipped).toBe(1);
    expect(plan.append).toEqual([["ร้านใหม่", "999", ""]]);
  });

  it("blocks a dest tab without headers or a name column", () => {
    expect(
      planSupplierAppend({
        destHeaders: ["", ""],
        destRows: [],
        destPairs: pairHeaders(["", ""]),
        incoming: [{ supplier_name: "ก" }],
      }).error,
    ).toMatch(/หัวคอลัมน์/);
    expect(
      planSupplierAppend({
        destHeaders: ["รหัส", "ที่อยู่"],
        destRows: [],
        destPairs: pairDestHeaders(["รหัส", "ที่อยู่"]),
        incoming: [{ supplier_name: "ก" }],
      }).error,
    ).toMatch(/ชื่อซัพพลายเออร์/);
  });
});
