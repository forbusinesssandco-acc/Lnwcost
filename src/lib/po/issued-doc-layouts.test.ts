import { describe, expect, it } from "vitest";
import {
  ISSUED_DOC_LAYOUT_IDS,
  issuedDocLayoutList,
  normalizeIssuedDocLayoutId,
} from "@/lib/po/issued-doc-layouts";

describe("issued-doc-layouts", () => {
  it("exposes classic and sunset only", () => {
    expect(issuedDocLayoutList()).toHaveLength(2);
    expect(ISSUED_DOC_LAYOUT_IDS).toEqual(["classic", "sunset"]);
    expect(issuedDocLayoutList().map((theme) => theme.id)).toEqual([...ISSUED_DOC_LAYOUT_IDS]);
  });

  it("normalizes retired and unknown ids to classic", () => {
    expect(normalizeIssuedDocLayoutId("")).toBe("classic");
    expect(normalizeIssuedDocLayoutId("nope")).toBe("classic");
    expect(normalizeIssuedDocLayoutId("emerald")).toBe("classic");
    expect(normalizeIssuedDocLayoutId("formal")).toBe("classic");
    expect(normalizeIssuedDocLayoutId("sunset")).toBe("sunset");
  });
});