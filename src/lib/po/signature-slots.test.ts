import { describe, expect, it } from "vitest";
import { withDefaultDocNumberRules } from "@/lib/po/doc-number-rules";
import {
  defaultSignatureSlotDrafts,
  isUserEditableSignatureSlot,
  reconcileSignatureSlotDrafts,
  resolveSignatureSlots,
} from "@/lib/po/signature-slots";
import { PO_COMPANY_PAYMENT_DEFAULTS } from "@/lib/po/po-company-for-pdf";
import type { PoDocumentInput } from "@/lib/po/types";

const company = {
  id: "c1",
  legalName: "ทดสอบ",
  branch: "",
  branchCode: "",
  address: "",
  phone: "",
  taxId: "",
  email: "",
  buyerName: "วรัญญา",
  paymentTerms: "",
  ...PO_COMPANY_PAYMENT_DEFAULTS,
  isDefault: true,
  createdAt: "",
  updatedAt: "",
} as const;

describe("isUserEditableSignatureSlot", () => {
  it("allows PO buyer and approver; blocks supplier", () => {
    expect(isUserEditableSignatureSlot("po", 0, 3)).toBe(true);
    expect(isUserEditableSignatureSlot("po", 1, 3)).toBe(false);
    expect(isUserEditableSignatureSlot("po", 2, 3)).toBe(true);
  });

  it("allows PQT issuer and approver; blocks quote recipient", () => {
    expect(isUserEditableSignatureSlot("pqt", 0, 3)).toBe(true);
    expect(isUserEditableSignatureSlot("pqt", 1, 3)).toBe(false);
    expect(isUserEditableSignatureSlot("pqt", 2, 3)).toBe(true);
  });

  it("allows sales issuer and approver; blocks customer", () => {
    expect(isUserEditableSignatureSlot("dn", 0, 3)).toBe(false);
    expect(isUserEditableSignatureSlot("dn", 1, 3)).toBe(true);
    expect(isUserEditableSignatureSlot("dn", 2, 3)).toBe(true);
  });

  it("allows only company slot on two-column tax invoice", () => {
    expect(isUserEditableSignatureSlot("inv", 0, 2)).toBe(false);
    expect(isUserEditableSignatureSlot("inv", 1, 2)).toBe(true);
  });
});

describe("resolveSignatureSlots", () => {
  it("uses official labels from document title when signatureLabels omitted", () => {
    const slots = resolveSignatureSlots({
      company: { ...company, buyerName: "วรัญญา" },
      docTitle: "ใบกำกับภาษี",
      partyLayout: "sales",
      companySignatureIndex: 1,
      signaturePng: null,
    });
    expect(slots.map((s) => s.label)).toEqual(["ผู้รับสินค้า", "ผู้รับเงิน"]);
    expect(slots).toHaveLength(2);
  });

  it("trims tax invoice slots to two when legacy payload has three", () => {
    const slots = resolveSignatureSlots({
      company,
      docTitle: "ใบกำกับภาษี",
      signatureSlots: [
        { label: "ผู้รับสินค้า", name: "a", signedDate: "" },
        { label: "ผู้รับเงิน", name: "b", signedDate: "" },
        { label: "ผู้มีอำนาจลงนาม", name: "c", signedDate: "" },
      ],
      signaturePng: null,
    });
    expect(slots).toHaveLength(2);
  });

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
    const slots = resolveSignatureSlots(input);
    expect(slots[1]?.name).toBe("วรัญญา");
    expect(slots[1]?.signaturePng).toEqual(new Uint8Array([1]));
    expect(slots[0]?.name).toBe("");
  });
});

describe("reconcileSignatureSlotDrafts", () => {
  it("keeps uploaded slot blobs when defaults are rebuilt", () => {
    const labels = ["ผู้รับสินค้า", "ผู้ส่งสินค้า", "ผู้อนุมัติ"] as const;
    const fresh = defaultSignatureSlotDrafts(labels, 1, company, "inv");
    const uploaded = new Blob(["x"], { type: "image/png" });
    const current = fresh.map((slot, index) => (index === 2 ? { ...slot, signature: uploaded } : slot));
    const merged = reconcileSignatureSlotDrafts(fresh, current, 1);
    expect(merged[2]?.signature).toBe(uploaded);
  });
});

describe("defaultSignatureSlotDrafts", () => {
  it("prefills issuer column from company settings", () => {
    const drafts = defaultSignatureSlotDrafts(
      ["ผู้รับสินค้า", "ผู้ส่งสินค้า", "ผู้อนุมัติ"],
      1,
      company,
      "inv",
    );
    expect(drafts[1]?.name).toBe("วรัญญา");
    expect(drafts[0]?.name).toBe("");
    expect(drafts[0]?.signedDate).toBe("");
  });

  it("prefills issuer slot only when issuing a new document from the app", () => {
    const drafts = defaultSignatureSlotDrafts(
      ["ผู้รับสินค้า", "ผู้ส่งสินค้า", "ผู้อนุมัติ"],
      1,
      company,
      "inv",
      undefined,
      undefined,
      "2026-12-08",
    );
    expect(drafts[0]?.signedDate).toBe("");
    expect(drafts[1]?.signedDate).toBe("2026-12-08");
    expect(drafts[2]?.signedDate).toBe("");
  });

  it("restores saved signature dates on user-side slots", () => {
    const drafts = defaultSignatureSlotDrafts(
      ["ผู้รับสินค้า", "ผู้ส่งสินค้า", "ผู้อนุมัติ"],
      1,
      company,
      "dn",
      undefined,
      ["2026-12-01", "2026-12-08", "2026-12-05"],
    );
    expect(drafts[0]?.signedDate).toBe("");
    expect(drafts[1]?.signedDate).toBe("2026-12-08");
    expect(drafts[2]?.signedDate).toBe("2026-12-05");
  });

  it("prefers per-kind issuer name over company default and launch snapshot", () => {
    const rules = withDefaultDocNumberRules();
    rules.pqt = { ...rules.pqt, issuerName: "ปุณฑริกา" };
    const withRules = { ...company, buyerName: "ค่าหลัก", docNumberRules: rules };
    const drafts = defaultSignatureSlotDrafts(
      ["ผู้เสนอราคา", "ผู้รับใบเสนอราคา", "ผู้อนุมัติ"],
      0,
      withRules,
      "pqt",
      "ค่าหลัก",
    );
    expect(drafts[0]?.name).toBe("ปุณฑริกา");
  });
});