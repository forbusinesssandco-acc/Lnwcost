import { describe, expect, it } from "vitest";
import { restoreBodySchema } from "@/lib/sheets/restore-body-schema";

const spreadsheetId = "a".repeat(20);

describe("restoreBodySchema", () => {
  it("accepts a small snapshot", () => {
    const parsed = restoreBodySchema.safeParse({
      spreadsheetId,
      snapshot: { docIds: ["doc-1"], tabs: { quotes: [{ doc_id: "doc-1" }] } },
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects oversized tab maps", () => {
    const tabs: Record<string, { n: string }[]> = {};
    for (let i = 0; i < 41; i += 1) tabs[`t${i}`] = [];
    expect(
      restoreBodySchema.safeParse({
        spreadsheetId,
        snapshot: { docIds: [], tabs },
      }).success,
    ).toBe(false);
  });
});
