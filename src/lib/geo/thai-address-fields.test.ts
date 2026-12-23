import { describe, expect, it } from "vitest";
import {
  composeThaiAddressString,
  emptyThaiAddressParts,
  normalizeStoredThaiAddress,
  parseThaiAddressString,
  partsFromPostalDigits,
  partsFromSubdistrictTyping,
  resolvePartsFromSubdistrictInput,
  applyThaiAreaToParts,
} from "@/lib/geo/thai-address-fields";
import {
  areasForExactSubdistrict,
  areasForPostalCode,
  searchPostalCodeOptions,
  searchSubdistrictAreas,
} from "@/lib/geo/thai-area";

describe("parseThaiAddressString", () => {
  it("reads Bangkok company seed-style lines", () => {
    const parts = parseThaiAddressString(
      "856/17 ถนนหลวงแพ่ง แขวงทับยาว เขตลาดกระบัง กรุงเทพมหานคร 10520",
    );
    expect(parts.houseNo).toBe("856/17");
    expect(parts.street).toBe("หลวงแพ่ง");
    expect(parts.subdistrict).toBe("ทับยาว");
    expect(parts.district).toBe("ลาดกระบัง");
    expect(parts.province).toBe("กรุงเทพมหานคร");
    expect(parts.postalCode).toBe("10520");
  });

  it("splits abbreviated ม. into house number and moo", () => {
    const parts = parseThaiAddressString("91 ม.9 ต.พระลับ อ.เมือง จ.ขอนแก่น 40000");
    expect(parts.houseNo).toBe("91");
    expect(parts.moo).toBe("9");
  });

  it("reads and composes หมู่ between house number and street", () => {
    const text = "856/17 หมู่ 5 ถนนหลวงแพ่ง แขวงทับยาว เขตลาดกระบัง กรุงเทพมหานคร 10520";
    const parts = parseThaiAddressString(text);
    expect(parts.houseNo).toBe("856/17");
    expect(parts.moo).toBe("5");
    expect(parts.street).toBe("หลวงแพ่ง");
    expect(composeThaiAddressString(parts)).toBe(
      composeThaiAddressString(parseThaiAddressString(text)),
    );
    expect(composeThaiAddressString({ ...parts, moo: "5" })).toContain("หมู่ 5");
  });

  it("round-trips composed provincial addresses with abbreviated labels", () => {
    const parts = {
      houseNo: "99",
      moo: "",
      street: "สุขุมวิท",
      subdistrict: "กันตัง",
      district: "กันตัง",
      province: "ตรัง",
      postalCode: "92110",
    };
    const text = composeThaiAddressString(parts);
    expect(text).toContain("ต.กันตัง");
    expect(text).toContain("อ.กันตัง");
    expect(text).toContain("จ.ตรัง");
    expect(composeThaiAddressString(parseThaiAddressString(text))).toBe(text);
  });

  it("does not prefix ถนน onto an English street name", () => {
    const text = composeThaiAddressString({
      houseNo: "53",
      moo: "",
      street: "Phathanachonnabot 4",
      subdistrict: "Khlong Song Ton Nun",
      district: "Lat Krabang",
      province: "Bangkok",
      postalCode: "10520",
    });
    expect(text).toContain("53 Phathanachonnabot 4");
    expect(text).not.toMatch(/ถนน/u);
  });

  it("round-trips an English admin area without switching to Thai", () => {
    const text = composeThaiAddressString({
      houseNo: "856/17",
      moo: "",
      street: "หลวงแพ่ง",
      subdistrict: "Thap Yao",
      district: "Lat Krabang",
      province: "Bangkok",
      postalCode: "10520",
    });
    expect(text).toContain("Khwaeng Thap Yao");
    expect(text).toContain("Khet Lat Krabang");
    expect(text).toContain("Bangkok");
    expect(parseThaiAddressString(text)).toMatchObject({
      subdistrict: "Thap Yao",
      district: "Lat Krabang",
      province: "Bangkok",
      postalCode: "10520",
    });
    expect(composeThaiAddressString(parseThaiAddressString(text))).toBe(text);
  });
});

describe("searchSubdistrictAreas", () => {
  it("lists every Bangkok บางมด when the name is complete", () => {
    expect(areasForExactSubdistrict("บางมด").length).toBeGreaterThanOrEqual(2);
    expect(searchSubdistrictAreas("บางมด", 12, "").length).toBeGreaterThanOrEqual(2);
  });

  it("does not treat a consonant-only prefix as an exact subdistrict", () => {
    expect(areasForExactSubdistrict("ลำล").some((row) => row.subdistrict === "ลาโละ")).toBe(false);
    expect(areasForExactSubdistrict("ลาโละ").some((row) => row.subdistrict === "ลาโละ")).toBe(true);
    expect(searchSubdistrictAreas("ลำล", 12, "").some((row) => row.subdistrict === "ลำลูกกา")).toBe(true);
  });

  it("filters by postal without crashing", () => {
    const hits = searchSubdistrictAreas("ทับ", 12, "10520");
    expect(hits.some((row) => row.subdistrict === "ทับยาว")).toBe(true);
  });

  it("lists subdistricts when postal is complete and query is empty", () => {
    const hits = searchSubdistrictAreas("", 12, "10520");
    expect(hits.length).toBeGreaterThan(1);
  });

  it("finds a subdistrict from its English name and spelling variants", () => {
    expect(searchSubdistrictAreas("Thap Yao", 12, "").some((row) => row.subdistrict === "ทับยาว")).toBe(true);
    expect(searchSubdistrictAreas("Klong Song", 12, "").some((row) => row.subdistrict === "คลองสอง")).toBe(true);
    expect(areasForExactSubdistrict("Klong Song Ton Nun").some((row) => row.subdistrict === "คลองสองต้นนุ่น")).toBe(true);
  });
});

describe("searchPostalCodeOptions", () => {
  it("suggests postal codes from a numeric prefix", () => {
    const hits = searchPostalCodeOptions("1052", 20);
    expect(hits.some((row) => row.name === "10520")).toBe(true);
  });
});

describe("postal lookup", () => {
  it("lists every subdistrict sharing a postal code", () => {
    const rows = areasForPostalCode(10520);
    expect(rows.some((row) => row.subdistrict === "ทับยาว")).toBe(true);
    expect(rows.length).toBeGreaterThan(1);
  });
});

describe("partsFromPostalDigits", () => {
  it("replaces auto-filled admin fields when postal changes", () => {
    const filled = parseThaiAddressString(
      "1 ถนนเทส แขวงทับยาว เขตลาดกระบัง กรุงเทพมหานคร 10520",
    );
    const next = partsFromPostalDigits(filled, "10");
    expect(next.postalCode).toBe("10");
    expect(next.subdistrict).toBe("");
    expect(next.district).toBe("");
    expect(next.province).toBe("");
  });

  it("drops subdistrict not in the new postal code", () => {
    const filled = parseThaiAddressString(
      "1 ถนนเทส แขวงทับยาว เขตลาดกระบัง กรุงเทพมหานคร 10520",
    );
    const next = partsFromPostalDigits(filled, "10110");
    expect(next.district).not.toBe("");
    expect(next.subdistrict).toBe("");
  });

  it("keeps English names when the postal code still matches", () => {
    const filled = applyThaiAreaToParts(
      { houseNo: "1", moo: "", street: "", subdistrict: "", district: "", province: "", postalCode: "" },
      { subdistrict: "ทับยาว", district: "ลาดกระบัง", province: "กรุงเทพมหานคร", postalCode: 10520 },
      true,
    );
    const next = partsFromPostalDigits(filled, "10520");
    expect(next.subdistrict).toBe("Thap Yao");
    expect(next.district).toBe("Lat Krabang");
    expect(next.province).toBe("Bangkok");
  });
});

describe("partsFromSubdistrictTyping", () => {
  it("does not auto-fill admin fields for ambiguous subdistrict names", () => {
    const next = partsFromSubdistrictTyping(emptyThaiAddressParts(), "บางมด");
    expect(next.subdistrict).toBe("บางมด");
    expect(next.district).toBe("");
    expect(next.postalCode).toBe("");
  });

  it("clears prior lookup fields while retyping", () => {
    const filled = parseThaiAddressString(
      "1 ถนนเทส แขวงทับยาว เขตลาดกระบัง กรุงเทพมหานคร 10520",
    );
    const next = partsFromSubdistrictTyping(filled, "ทับ");
    expect(next.subdistrict).toBe("ทับ");
    expect(next.district).toBe("");
    expect(next.postalCode).toBe("");
  });
});

describe("normalizeStoredThaiAddress", () => {
  it("leaves foreign or free-text lines unchanged", () => {
    expect(normalizeStoredThaiAddress("123 Main St, Singapore")).toBe("123 Main St, Singapore");
  });

  it("canonicalizes long-form Thai admin prefixes", () => {
    const next = normalizeStoredThaiAddress(
      "99 ถนนสุขุมวิท ตำบลกันตัง อำเภอกันตัง จังหวัดตรัง 92110",
    );
    expect(next).toBe(composeThaiAddressString(parseThaiAddressString(next)));
    expect(next).toContain("ต.กันตัง");
  });

  it("repairs OCR-garbled tambon and province from the Thai area table", () => {
    expect(normalizeStoredThaiAddress("46 ม.6 ต.บางกระทีก อ.สามพราน จ.นครปฐม 73210")).toContain("บางกระทึก");
    expect(normalizeStoredThaiAddress("91 ม.9 ต.พระลับ อ.เมือง จ.ขอนแกน 40000")).toContain("ขอนแก่น");
    expect(normalizeStoredThaiAddress("91 ม.9 ต.พระลับ อ.เมือง จ.ขอนแกน 40000")).toContain("เมืองขอนแก่น");
  });

  it("keeps English admin names when the source address is English", () => {
    const next = normalizeStoredThaiAddress(
      "46 M.6 Tambon Bang Krathuek Amphoe Sam Phran Nakhon Pathom 73210",
    );
    expect(next).toContain("Bang Krathuek");
    expect(next).toContain("Nakhon Pathom");
    expect(next).not.toMatch(/[ก-๙]/u);
  });
});

describe("resolvePartsFromSubdistrictInput", () => {
  it("fills admin area when subdistrict is known", () => {
    const next = resolvePartsFromSubdistrictInput({
      houseNo: "1/2",
      moo: "",
      street: "",
      subdistrict: "ทับยาว",
      district: "",
      province: "",
      postalCode: "",
    });
    expect(next.district).toBe("ลาดกระบัง");
    expect(next.postalCode).toBe("10520");
  });

  it("fills English admin names when the subdistrict is English", () => {
    const next = resolvePartsFromSubdistrictInput({
      houseNo: "1/2",
      moo: "",
      street: "",
      subdistrict: "Thap Yao",
      district: "",
      province: "",
      postalCode: "",
    });
    expect(next.subdistrict).toBe("Thap Yao");
    expect(next.district).toBe("Lat Krabang");
    expect(next.province).toBe("Bangkok");
    expect(next.postalCode).toBe("10520");
  });

  it("stays incomplete when the subdistrict name is ambiguous", () => {
    const next = resolvePartsFromSubdistrictInput({
      houseNo: "",
      moo: "",
      street: "",
      subdistrict: "บางมด",
      district: "",
      province: "",
      postalCode: "",
    });
    expect(next.district).toBe("");
    expect(next.postalCode).toBe("");
  });
});