import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  cleanPartyAddress,
  extractInterleavedSellerName,
  extractLabeledVendorName,
  extractStackedParty,
  normalizePdfThaiText,
  normalizeThaiCompanySuffix,
  normalizeThaiPartyOcr,
  normalizeThaiPersonOcr,
  stripSalesDepartmentLabel,
  presentDocumentFields,
  readDocumentFacts,
  repairThaiQuoteOcr,
} from "@/lib/parse/document-facts";

describe("normalizeThaiPersonOcr", () => {
  it("repairs a garbled bilingual sign-off name", () => {
    const raw = "เกียรตศิ กั ดิ กฤตยานาํ สิน";
    expect(normalizeThaiPersonOcr(raw)).toBe("เกียรติศักดิ์ กฤตยานำสิน");
  });

  it("does not treat the sales department label as a person name", () => {
    expect(stripSalesDepartmentLabel("ฝ่ายขาย")).toBe("");
    expect(stripSalesDepartmentLabel("ฝ่ายบริการลูกค้า 01")).toBe("");
    expect(stripSalesDepartmentLabel("เกียรติศักดิ์ กฤตยานำสิน ผู้จัดการฝ่ายขาย")).toBe(
      "เกียรติศักดิ์ กฤตยานำสิน",
    );
  });
});

describe("normalizePdfThaiText", () => {
  it("rejoins sara am and restores Thai tone marks from PDF Latin stand-ins", () => {
    expect(normalizePdfThaiText("จํากัด")).toBe("จำกัด");
    expect(normalizePdfThaiText("เทีÉยว")).toBe("เที่ยว");
    expect(normalizePdfThaiText("ทัÊงสิÊน")).toBe("ทั้งสิ้น");
    expect(normalizePdfThaiText("สำานักงานใหญ่")).toBe("สำนักงานใหญ่");
    expect(normalizePdfThaiText("(สำานักงานใหญ)่")).toBe("(สำนักงานใหญ่)");
    expect(normalizePdfThaiText("ลูกคา้")).toBe("ลูกค้า");
    expect(normalizePdfThaiText("หนองซํÊาซาก")).toBe("หนองซ้ำซาก");
  });
});

describe("normalizeThaiCompanySuffix", () => {
  it("reunites split OCR suffix and keeps a space before จำกัด", () => {
    expect(normalizeThaiCompanySuffix("บริษัท คัฟเวอร์ซายน์ จำ กัด")).toBe("บริษัท คัฟเวอร์ซายน์ จำกัด");
    expect(normalizeThaiCompanySuffix("บริษัท เอ จำกัด")).toBe("บริษัท เอ จำกัด");
    expect(normalizeThaiCompanySuffix("บริษัท เอจำกัด")).toBe("บริษัท เอ จำกัด");
  });

  it("does not leave จำกัด glued to the trade name", () => {
    const name = normalizeThaiPartyOcr("บริษัท คัฝเวอรซ์ ายน์จำกัด");
    expect(name).toBe("บริษัท คัฟเวอร์ซายน์ จำกัด");
    expect(name).not.toMatch(/\Sจำกัด/);
  });
});

describe("extractInterleavedSellerName", () => {
  it("keeps Swift trade name and suffix when Anydoc flattens the header", () => {
    const markdown =
      "**Seller : Swift engineering and service** 0989953993 **Doc. No. :** QO-20261100016 **company limited** toswiftcs@gmail.com";
    expect(extractInterleavedSellerName(markdown)).toBe("Swift engineering and service company limited");
  });
});

describe("readDocumentFacts seller address", () => {
  it("keeps Thai and English address blocks separate without filling missing parts", () => {
    const seller = "12/7  หมู่ 5\nต.บางพระ อ.เมือง จ.ฉะเชิงเทรา 24000";
    const buyer = "41 Rama IV Road\nBangkok, Thailand";
    const { facts } = readDocumentFacts(`ที่อยู่ผู้ขาย: ${seller}\nโทร 021234567\nBill To: ABC\nAddress: ${buyer}\nTax ID: 123`);
    expect(facts.sellerAddress).toBe(seller);
    expect(facts.customerAddress).toBe(buyer);
  });

  it("does not copy a buyer-only street into the seller field or vice versa", () => {
    const address = "123/4 ถนนพระราม 4 กรุงเทพฯ 10110";
    expect(readDocumentFacts(`ลูกค้า: ก\nที่อยู่: ${address}`).facts).toMatchObject({ sellerAddress: "", customerAddress: address });
    expect(readDocumentFacts(`ที่อยู่: ${address}`).facts.customerAddress).toBe("");
  });

  it("keeps the English address lines and ignores Due Date", () => {
    const markdown = `
Swift engineering and service
Address: 53 Phathanachonbot 4
Klongsongtonnoon Ladkrabang
Bangkok Thailand 10520
**Due Date :** 12/2026
`;
    const { facts } = readDocumentFacts(markdown);
    expect(facts.sellerAddress).toBe(
      "53 Phathanachonbot 4\nKlongsongtonnoon Ladkrabang\nBangkok Thailand 10520",
    );
  });

  it("rebuilds a seller address when quote columns interleave Due Date", () => {
    const markdown =
      "**Seller : Swift engineering and service** **Address :** 53 Phathanachonnabot 4 **Accept Date :**- Klongsongtonnoon Ladkrabang 05/12/2026 **Due Date :** Bangkok Thailand 10520 **Ref. :**- **Customer : 4 ENGINEERING** **Address :** 856/17 Luang Phaeng Thap Yao Lat Krabang Bangkok Thailand 10520";
    const { facts } = readDocumentFacts(markdown);
    expect(facts.sellerAddress).toBe(
      "53 Phathanachonnabot 4\nKlongsongtonnoon Ladkrabang\nBangkok Thailand 10520",
    );
  });

  it("does not treat 12/2026 plus a postal code as a Thai house address", () => {
    const markdown = "12/2026 **Due Date :** Bangkok Thailand 10520";
    const { facts } = readDocumentFacts(markdown);
    expect(facts.sellerAddress).toBe("");
  });

  it("still reads a Thai house number with a postal code", () => {
    const markdown = "ที่อยู่ 23/2 ม.5 ต.บางพระ อ.เมือง จ.ฉะเชิงเทรา 24000";
    const { facts } = readDocumentFacts(markdown);
    expect(facts.sellerAddress).toContain("23/2");
    expect(facts.sellerAddress).toContain("24000");
  });

  it("strips transfer labels from a multiline address", () => {
    const raw = "กรุงเทพมหานคร 10520\nขนส่งโดย / TRANSFER BY";
    expect(cleanPartyAddress(raw)).toBe("กรุงเทพมหานคร 10520");
  });

  it("reads project name from old and new labels", () => {
    expect(readDocumentFacts("ชื่อโครงการ: งานสนามบิน").facts.referenceNo).toBe("งานสนามบิน");
    expect(readDocumentFacts("ชื่อโปรเจกต์: งานสนามบิน").facts.referenceNo).toBe("งานสนามบิน");
  });

  it("reads Swift contact-back line without ผู้ prefix", () => {
    const markdown = [
      "Swift engineering and service company limited",
      "ติดต่อกลับ กัญทิมา 0990649152",
      "ฝ่ายบริการลูกค้า 01",
      "0989953993",
      "toswiftcs@gmail.com",
    ].join("\n");
    const { facts } = readDocumentFacts(markdown);
    expect(facts.salesperson).toBe("กัญทิมา");
    expect(facts.preparedBy).toBe("ฝ่ายบริการลูกค้า 01");
  });

  it("reads KK vendor address and ignores buyer TO block", () => {
    const sample = join(process.cwd(), "scripts", "vision-sample.txt");
    const markdown = readFileSync(sample, "utf8");
    const { facts } = readDocumentFacts(markdown);
    expect(facts.sellerAddress).toContain("455/17");
    expect(facts.sellerAddress).toContain("10400");
    expect(facts.sellerAddress).not.toContain("10520");
    expect(facts.sellerAddress).not.toMatch(/ขนส่งโดย|TRANSFER BY/i);
  });
});

describe("normalizePdfThaiText", () => {
  it("maps issued-doc Cyrillic tone stand-ins to Thai", () => {
    expect(normalizePdfThaiText("พืѸนทีѷตัѸงหมืѷน")).toBe("พื้นที่ตั้งหมื่น");
  });
});

describe("extractLabeledVendorName", () => {
  it("reads glued ซัพพลายเออร์ before ผู้ติดต่อ after issued-doc PDF glyph repair", () => {
    const raw =
      "ซัพพลǨยเออร์Swift engineering and serviceผู้ติดต่อกัญทิมา\ncompany limitedโทร098-995-3993";
    expect(repairThaiQuoteOcr(raw)).toContain("ซัพพลายเออร์Swift");
    expect(extractLabeledVendorName(raw).toLowerCase()).toContain("swift engineering");
  });
});

describe("extractStackedParty", () => {
  it("does not treat customer โทรศัพท์ as stacked seller โทร", () => {
    expect(extractStackedParty("โทรศัพท์\n091-1930412 /061-6495551").phone).toBe("");
    expect(extractStackedParty("โทรศัพท์091-1930412 / 061-6495551").phone).toBe("");
    expect(extractStackedParty("ซัพพลายเออร์Swift engineering\nโทร098-995-3993").sellerName).toContain(
      "Swift",
    );
  });
});

describe("presentDocumentFields", () => {
  it("keeps seller and customer branch fields", () => {
    expect(
      presentDocumentFields({
        sellerBranch: "สำนักงานใหญ่",
        sellerBranchCode: "00000",
        customerBranch: "สำนักงานใหญ่",
        customerBranchCode: "00000",
      }),
    ).toMatchObject({
      sellerBranch: "สำนักงานใหญ่",
      sellerBranchCode: "00000",
      customerBranch: "สำนักงานใหญ่",
      customerBranchCode: "00000",
    });
  });
});
