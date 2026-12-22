import { describe, expect, it } from "vitest";
import { QUOTE_HEADERS } from "@/constants/sheets";
import { headerRowsForSchema, planSchemaHeaderWrite } from "@/lib/sheets/sheet-header-rows";

describe("planSchemaHeaderWrite", () => {
  it("writes the full canonical row on an empty tab", () => {
    const plan = planSchemaHeaderWrite([], QUOTE_HEADERS);
    expect(plan).toEqual({ kind: "full", values: headerRowsForSchema(QUOTE_HEADERS) });
  });

  it("appends only missing headers when the anchor column is already present", () => {
    const rows = [["doc_id", "custom_note"]];
    const plan = planSchemaHeaderWrite(rows, QUOTE_HEADERS);
    expect(plan?.kind).toBe("append");
    if (plan?.kind === "append") {
      expect(plan.start).toBe(2);
      expect(plan.missing.includes("doc_type")).toBe(true);
      expect(plan.missing.includes("custom_note")).toBe(false);
    }
  });
});