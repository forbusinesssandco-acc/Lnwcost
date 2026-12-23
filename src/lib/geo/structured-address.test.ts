import { expect, it } from "vitest";
import { addressColumns, composeAddress } from "./structured-address";
import { ADDRESS_HEADERS, REQUIRED_TABS } from "@/constants/sheets";

it("retains source spelling and rejects conflicting postcodes", () => {
  const raw = "45 Khwaeng Khlong Toei, Khet Khlong Toei, Bangkok 10110";
  const fields = addressColumns(raw, "seller_");
  expect(fields.seller_address_subdistrict).toBe("Khlong Toei");
  expect(composeAddress(fields, "seller_")).toBe("45 Khwaeng Khlong Toei Khet Khlong Toei Bangkok 10110");
  expect(addressColumns(raw.replace("10110", "92110"))).toEqual({});
  const thai = "45 แขวงคลองเตย เขตคลองเตย กรุงเทพมหานคร 10110";
  expect(composeAddress(addressColumns(thai))).toBe(thai);
  expect(addressColumns("23/2 ม.5 ต.บางพระ อ.เมือง จ.ฉะเชิงเทรา 24000")).toMatchObject({
    address_line1: "23/2",
    address_line2: "หมู่ 5",
    address_district: "เมืองฉะเชิงเทรา",
  });
  expect(addressColumns("53 Phathanachonnabot 4\nKlongsongtonnoon Ladkrabang\nBangkok Thailand 10520").address_subdistrict).toBe(
    "Khlong Song Ton Nun",
  );
  expect(composeAddress({
    address_line1: "53",
    address_line2: "Phathanachonnabot 4",
    address_subdistrict: "Khlong Song Ton Nun",
    address_district: "Lat Krabang",
    address_province: "Bangkok",
    address_postal_code: "10520",
  })).toBe("53 Phathanachonnabot 4 Khwaeng Khlong Song Ton Nun Khet Lat Krabang Bangkok 10520");
  expect(addressColumns("46 ม.6 ต.บางกระทีก อ.สามพราน จ.นครปฐม 73210").address_subdistrict).toBe("บางกระทึก");
  const mixed = addressColumns("856/17 ถนนหลวงแพ่ง Khwaeng Thap Yao Khet Lat Krabang Bangkok 10520");
  expect(mixed.address_line1).toBe("856/17");
  expect(mixed.address_line2).toContain("หลวงแพ่ง");
  expect(mixed.address_subdistrict).toBe("Thap Yao");
  expect(mixed.address_district).toBe("Lat Krabang");
  expect(mixed.address_province).toBe("Bangkok");
});

it("covers every address column in the workbook", () => {
  for (const tab of REQUIRED_TABS) {
    const headers: readonly string[] = tab.headers;
    expect(headers.filter((key) => key === "address" || key.endsWith("_address"))).toEqual([]);
    for (const prefix of ["", "seller_", "customer_", "counterparty_"]) {
      if (!headers.includes(`${prefix}address_line1`)) continue;
      for (const column of ADDRESS_HEADERS) expect(headers).toContain(prefix + column);
    }
  }
});
