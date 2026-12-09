import { describe, expect, it } from "vitest";
import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import { ISSUED_DOC_FIELDS } from "@/lib/po/issued-doc-fields";
import { SALES_DOC_EDITOR } from "@/lib/po/sales-doc-mode";

describe("issuedDocFields", () => {
  it("covers every issued doc kind", () => {
    for (const kind of ISSUED_DOC_KINDS) {
      expect(ISSUED_DOC_FIELDS[kind]).toBeDefined();
    }
  });

  it("matches sales doc editor modes", () => {
    const editorKinds = new Set(
      Object.values(SALES_DOC_EDITOR).map((config) => config.issuedDocKind),
    );
    for (const kind of ISSUED_DOC_KINDS) {
      expect(editorKinds.has(kind)).toBe(true);
    }
  });
});