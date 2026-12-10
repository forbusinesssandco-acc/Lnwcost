import { describe, expect, it } from "vitest";
import {
  issuedDocDrivePdfFileName,
  issuedDocDrivePdfNameMatches,
  attachmentFileMatchesQuoteRef,
  isIssuedKindAttachmentPdf,
  isLnwcostIssuedDocNumberStem,
  issuedDocNumberFromDrivePdfFileName,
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

describe("issuedDocNumberFromDrivePdfFileName", () => {
  it("reads doc numbers from new, bare, and legacy Drive names", () => {
    expect(issuedDocNumberFromDrivePdfFileName("PO691210-01 (หจก.สหรุ่งเรืองวิศวกรรม).pdf")).toBe(
      "PO691210-01",
    );
    expect(issuedDocNumberFromDrivePdfFileName("PQT691208-04.pdf")).toBe("PQT691208-04");
    expect(issuedDocNumberFromDrivePdfFileName("PO691210-01.pdf (หจก.สหรุ่งเรืองวิศวกรรม)")).toBe(
      "PO691210-01",
    );
    expect(
      issuedDocNumberFromDrivePdfFileName(
        "หจก.สหรุ่งเรืองวิศวกรรม_QT2026110059_บริษัท โฟร์ เอ.pdf",
      ),
    ).toBe("");
    expect(issuedDocNumberFromDrivePdfFileName("ใบเสนอราคา QT2026110059.pdf")).toBe("");
  });
});

describe("isLnwcostIssuedDocNumberStem", () => {
  it("rejects supplier quote numbers kept beside issued PO PDFs", () => {
    expect(isLnwcostIssuedDocNumberStem("QT2026110059")).toBe(false);
    expect(isLnwcostIssuedDocNumberStem("PO691210-01")).toBe(true);
  });
});

describe("issued kind attachments", () => {
  it("flags supplier quote PDFs and matches เลขที่อ้างอิง on PO", () => {
    const supplierPdf = "หจก.สหรุ่งเรืองวิศวกรรม_QT2026110059_บริษัท โฟร์ เอ.pdf";
    expect(isIssuedKindAttachmentPdf(supplierPdf)).toBe(true);
    expect(isIssuedKindAttachmentPdf("PO691210-01 (หจก.).pdf")).toBe(false);
    expect(attachmentFileMatchesQuoteRef(supplierPdf, "QT2026110059")).toBe(true);
    expect(attachmentFileMatchesQuoteRef("ใบเสนอราคา QT2026110059.pdf", "QT2026110059")).toBe(true);
  });
});
