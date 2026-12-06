import { describe, expect, it } from "vitest";
import { defaultSignatureSlotDrafts, resolveSignatureSlots } from "@/lib/po/signature-slots";
import type { PoDocumentInput } from "@/lib/po/types";

const company = {
  id: "c1",
  legalName: "ทดสอบ",
  branch: "",
  address: "",
  phone: "",
  taxId: "",
  email: "",
  buyerName: "วรัญญา",
  paymentTerms: "",
  isDefault: true,
  updatedAt: "",
} as const;

describe("resolveSignatureSlots", () => {
  it("maps legacy single signature to the issuer column", () => {
    const input = {
      company: { ...company, buyerName: "วรัญญา" },
      signaturePng: new Uint8Array([1]),
      signatureLabels: ["ผู้รับสินค้า", "ผู้ส่งสินค้า", "ผู้อนุมัติ"] as const,
      companySignatureIndex: 1,
    } satisfies Pick<
      PoDocumentInput,
      "company" | "signaturePng" | "signatureLabels" | "companySignatureIndex"
    >;
    const slots = resolveSignatureSlots(input as PoDocumentInput);
    expect(slots[1]?.name).toBe("วรัญญา");
    expect(slots[1]?.signaturePng).toEqual(new Uint8Array([1]));
    expect(slots[0]?.name).toBe("");
  });
});

describe("defaultSignatureSlotDrafts", () => {
  it("prefills issuer column from company settings", () => {
    const drafts = defaultSignatureSlotDrafts(
      ["ผู้รับสินค้า", "ผู้ส่งสินค้า", "ผู้อนุมัติ"],
      1,
      company,
    );
    expect(drafts[1]?.name).toBe("วรัญญา");
    expect(drafts[0]?.name).toBe("");
  });
});