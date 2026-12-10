import { describe, expect, it } from "vitest";
import {
  issuedDocDrivePdfFileName,
  issuedDocDrivePdfNameMatches,
} from "@/lib/po/drive-pdf-name";

describe("issuedDocDrivePdfFileName", () => {
  it("puts the party name before .pdf", () => {
    expect(issuedDocDrivePdfFileName("PQT691208-04", "บริษัท เค.เค.อินเตอร์เนชั่นแนล จำกัด")).toBe(
      "PQT691208-04 (บริษัท เค.เค.อินเตอร์เนชั่นแนล จำกัด).pdf",
    );
    expect(issuedDocDrivePdfFileName("PO691210-01", "หจก.สหรุ่งเรืองวิศวกรรม")).toBe(
      "PO691210-01 (หจก.สหรุ่งเรืองวิศวกรรม).pdf",
    );
  });

  it("drops an empty party and spaces out Drive-rejected characters", () => {
    expect(issuedDocDrivePdfFileName(" PO1 ", "  ")).toBe("PO1.pdf");
    expect(issuedDocDrivePdfFileName("PO1", 'a/b:c*d?e"f<g>h|i')).toBe("PO1 (a b c d e f g h i).pdf");
  });
});

describe("issuedDocDrivePdfNameMatches", () => {
  it("accepts the bare file or a party suffix", () => {
    expect(issuedDocDrivePdfNameMatches("PO691210-01.pdf", "PO691210-01")).toBe(true);
    expect(
      issuedDocDrivePdfNameMatches("PO691210-01 (หจก.สหรุ่งเรืองวิศวกรรม).pdf", " PO691210-01 "),
    ).toBe(true);
    expect(issuedDocDrivePdfNameMatches("PO691210-01.pdf (หจก.สหรุ่งเรืองวิศวกรรม)", "PO691210-01")).toBe(
      true,
    );
    expect(issuedDocDrivePdfNameMatches("PO691210-01.pdf (x", "PO691210-01")).toBe(false);
    expect(issuedDocDrivePdfNameMatches("x PO691210-01.pdf (a)", "PO691210-01")).toBe(false);
    expect(issuedDocDrivePdfNameMatches("PO691210-02.pdf", "PO691210-01")).toBe(false);
    expect(issuedDocDrivePdfNameMatches("PO691210-01.pdf", "  ")).toBe(false);
  });
});
