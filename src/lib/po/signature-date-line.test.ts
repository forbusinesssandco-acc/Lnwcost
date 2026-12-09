import { describe, expect, it } from "vitest";
import {
  parseSignatureDateParts,
  signatureDateFilledLabel,
  signatureDateSegmentInk,
} from "@/lib/po/signature-date-line";

describe("parseSignatureDateParts", () => {
  it("splits ISO into day month BE year", () => {
    expect(parseSignatureDateParts("2026-12-08")).toEqual(["08", "12", "2569"]);
  });

  it("splits manual slash input", () => {
    expect(parseSignatureDateParts("8/12/2569")).toEqual(["8", "12", "2569"]);
  });
});

describe("signatureDateFilledLabel", () => {
  it("joins ISO parts without dots", () => {
    expect(signatureDateFilledLabel("2026-12-08")).toBe("08/12/2569");
  });

  it("keeps manual slash text", () => {
    expect(signatureDateFilledLabel("8/12/2569")).toBe("8/12/2569");
  });
});

describe("signatureDateSegmentInk", () => {
  const measure = (text: string) => text.length * 4;

  it("fills empty segment with dots", () => {
    expect(signatureDateSegmentInk("", 32, measure)).toBe("........");
  });
});