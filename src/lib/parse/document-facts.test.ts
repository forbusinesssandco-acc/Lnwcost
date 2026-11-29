import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cleanPartyAddress, readDocumentFacts } from "@/lib/parse/document-facts";

describe("readDocumentFacts seller address", () => {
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
