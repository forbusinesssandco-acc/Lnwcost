import { describe, expect, it } from "vitest";
import { SALES_DOC_HEADERS, SALES_DOC_LINE_HEADERS } from "@/constants/sheets";
import {
  gridsMatchIssuedKindSchema,
  issuedDocLineTabTitle,
  issuedDocTabTitle,
} from "@/lib/sheets/issued-doc-tabs";

describe("gridsMatchIssuedKindSchema", () => {
  it("accepts po tabs when headers are complete", () => {
    const doc = issuedDocTabTitle("po")!;
    const line = issuedDocLineTabTitle("po")!;
    expect(
      gridsMatchIssuedKindSchema(
        [
          { title: doc, headers: [...SALES_DOC_HEADERS] },
          { title: line, headers: [...SALES_DOC_LINE_HEADERS] },
        ],
        "po",
      ),
    ).toBe(true);
  });

  it("rejects when a tab is missing", () => {
    const doc = issuedDocTabTitle("pqt")!;
    expect(gridsMatchIssuedKindSchema([{ title: doc, headers: [...SALES_DOC_HEADERS] }], "pqt")).toBe(
      false,
    );
  });
});