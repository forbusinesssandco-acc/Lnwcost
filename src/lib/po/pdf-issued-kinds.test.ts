import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { ISSUED_DOC_KINDS, type IssuedDocKind } from "@/constants/sheets";
import { buildBlankIssuedDocPreviewPdf } from "@/lib/po/blank-preview-pdf";
import { issuedDocFields } from "@/lib/po/issued-doc-fields";
import { PO_COMPANY_PAYMENT_DEFAULTS } from "@/lib/po/po-company-for-pdf";
import { buildPurchaseOrderPdf } from "@/lib/po/pdf";
import { SALES_DOC_EDITOR, type SalesDocEditorMode } from "@/lib/po/sales-doc-mode";
import type { PoLineInput, PoSignatureSlot } from "@/lib/po/types";

const KIND_MODE: Record<IssuedDocKind, SalesDocEditorMode> = {
  po: "po",
  pqt: "quote",
  inv: "tax-invoice",
  dn: "delivery-note",
  ivi: "invoice",
  bn: "billing",
  rcpt: "receipt",
};

/** 1×1 PNG — พอให้ embed QR ในบล็อกชำระเงิน */
const TINY_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00,
  0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00,
  0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4,
  0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

const fontBytes = () => new Uint8Array(readFileSync("public/fonts/Sarabun-Regular.ttf"));

const previewCompany = {
  id: "c1",
  legalName: "บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่นส์ จำกัด",
  branch: "สำนักงานใหญ่",
  address: "856/17 ถนนหลวงแพ่ง แขวงทับยาว เขตลาดกระบัง กรุงเทพมหานคร 10519",
  phone: "0859069879",
  taxId: "0105569018211",
  email: "info@4es.co.th",
  paymentTerms: "เงินสด",
  buyerName: "วรัญญา",
  bankName: "ธนาคารกสิกรไทย",
  bankAccountNumber: "123-4-56789-0",
  bankAccountName: "บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่นส์ จำกัด",
  promptPayId: "0812345678",
  quoteValidityText: "7 วัน",
  quoteDepositTerms: "30% เมื่อสั่งงาน",
  quoteWorkScope: "",
  isDefault: true,
  createdAt: "",
  updatedAt: "",
};

const FIVE_LINES: PoLineInput[] = [
  { description: "Shaft 25*220 SS400", quantity: "2", unit: "ชิ้น", unitPrice: "1600", discount: "0" },
  { description: "Shaft 25*131 SS400", quantity: "2", unit: "ชิ้น", unitPrice: "950", discount: "0" },
  { description: "Bush 25.2-35-71", quantity: "2", unit: "ชิ้น", unitPrice: "650", discount: "0" },
  { description: "Bush 25.2-35-21", quantity: "2", unit: "ชิ้น", unitPrice: "450", discount: "0" },
  { description: "ค่าขนส่ง", quantity: "1", unit: "ครั้ง", unitPrice: "300", discount: "0" },
];

function taxLines(lines: PoLineInput[]): PoLineInput[] {
  return lines.map((line, index) => ({
    ...line,
    itemKind: index < 4 ? "สินค้า" : "บริการ",
    itemCategory: index < 4 ? "วัสดุ" : "ขนส่ง",
  }));
}

function signatureSlots(mode: SalesDocEditorMode, docDate: string): PoSignatureSlot[] {
  const config = SALES_DOC_EDITOR[mode];
  return config.signatureLabels.map((label, index) => ({
    label,
    name: index === config.companySignatureIndex ? previewCompany.buyerName : "",
    signaturePng: index === config.companySignatureIndex ? TINY_PNG : null,
    signedDate: index === config.companySignatureIndex ? docDate : "",
  }));
}

async function pageCount(bytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(bytes);
  return doc.getPageCount();
}

describe.each(ISSUED_DOC_KINDS)("issued format preview PDF (%s)", (kind) => {
  it("renders a non-empty PDF", async () => {
    const qr = issuedDocFields(kind).paymentBlockPdf ? TINY_PNG : null;
    const bytes = await buildBlankIssuedDocPreviewPdf(
      previewCompany,
      kind,
      `DOC-${kind}`,
      "2026-12-14",
      fontBytes(),
      null,
      undefined,
      qr,
    );
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe("%PDF-");
    expect(bytes.byteLength).toBeGreaterThan(3000);
    const pages = await pageCount(bytes);
    expect(pages).toBeGreaterThanOrEqual(1);
    expect(pages).toBeLessThanOrEqual(2);
  });
});

describe.each(ISSUED_DOC_KINDS)("issued footer packing (%s)", (kind) => {
  it(
    "does not break before the footer when five sample lines still fit one page",
    async () => {
      const mode = KIND_MODE[kind];
      const config = SALES_DOC_EDITOR[mode];
      const docDate = "2026-12-14";
      const salesParty = mode !== "po";
      const fields = issuedDocFields(kind);
      const lines = kind === "inv" ? taxLines(FIVE_LINES) : FIVE_LINES;

      const bytes = await buildPurchaseOrderPdf(
        {
          company: {
            legalName: previewCompany.legalName,
            branch: previewCompany.branch,
            address: previewCompany.address,
            phone: previewCompany.phone,
            taxId: previewCompany.taxId,
            email: previewCompany.email,
            buyerName: previewCompany.buyerName,
            bankName: previewCompany.bankName,
            bankAccountNumber: previewCompany.bankAccountNumber,
            bankAccountName: previewCompany.bankAccountName,
            promptPayId: previewCompany.promptPayId,
            quoteValidityText: previewCompany.quoteValidityText,
            quoteDepositTerms: previewCompany.quoteDepositTerms,
            quoteWorkScope: "",
            paymentTerms: previewCompany.paymentTerms,
          },
          partySectionTitle: config.partySectionTitle,
          logoPng: null,
          signaturePng: null,
          partyLayout: config.partyLayout,
          docTitle: config.docTitle,
          signatureLabels: config.signatureLabels,
          signatureSlots: signatureSlots(mode, docDate),
          issuerContactLabel: config.issuerContactLabel,
          counterpartyContactLabel: config.counterpartyContactLabel,
          dueDateLabel: config.dueDateLabel,
          companySignatureIndex: config.companySignatureIndex,
          number: `SAMPLE-${kind}-01`,
          docDate,
          deliveryDate: salesParty ? docDate : "",
          paymentTerms: previewCompany.paymentTerms,
          sellerName: "บริษัท ลูกค้าตัวอย่าง จำกัด",
          sellerAddress: "123 ถนนตัวอย่าง กรุงเทพฯ 10110",
          sellerTaxId: "0105555555555",
          sellerPhone: "02-000-0000",
          sellerEmail: "buyer@example.com",
          sellerContact: "ผู้ติดต่อ",
          lines,
          billDiscount: "0",
          includeVat: fields.includeVatToggle,
          remarks: salesParty ? "หมายเหตุตัวอย่าง" : "",
          projectTitle: kind === "pqt" ? "งานซ่อมเครื่องจักร" : undefined,
          quoteValidityText: kind === "pqt" ? previewCompany.quoteValidityText : undefined,
          quoteDepositTerms: kind === "pqt" ? previewCompany.quoteDepositTerms : undefined,
          promptPayQrPng: fields.paymentBlockPdf ? TINY_PNG : null,
          customerReferenceNo: fields.customerReferenceNo ? "REF-2026-001" : undefined,
          documentCopyLabel: fields.documentCopyLabel ? "ต้นฉบับ" : undefined,
          taxInvoiceBookNo: kind === "inv" ? "INV-2026/01" : undefined,
          whtAmount: fields.whtAmount ? "0" : undefined,
          billingIncludedInvoices: undefined,
        },
        fontBytes(),
      );

      const pages = await pageCount(bytes);
      expect(pages).toBe(1);
    },
    30_000,
  );
});

describe("issued billing note with included invoices (bn)", () => {
  it("packs one included invoice and five lines without an extra blank page", async () => {
    const mode = KIND_MODE.bn;
    const config = SALES_DOC_EDITOR[mode];
    const docDate = "2026-12-14";
    const bytes = await buildPurchaseOrderPdf(
      {
        company: {
          legalName: previewCompany.legalName,
          branch: previewCompany.branch,
          address: previewCompany.address,
          phone: previewCompany.phone,
          taxId: previewCompany.taxId,
          email: previewCompany.email,
          buyerName: previewCompany.buyerName,
          bankName: previewCompany.bankName,
          bankAccountNumber: previewCompany.bankAccountNumber,
          bankAccountName: previewCompany.bankAccountName,
          promptPayId: previewCompany.promptPayId,
          paymentTerms: previewCompany.paymentTerms,
          quoteValidityText: "",
          quoteDepositTerms: "",
          quoteWorkScope: "",
        },
        partySectionTitle: config.partySectionTitle,
        logoPng: null,
        signaturePng: null,
        partyLayout: config.partyLayout,
        docTitle: config.docTitle,
        signatureLabels: config.signatureLabels,
        signatureSlots: signatureSlots(mode, docDate),
        issuerContactLabel: config.issuerContactLabel,
        counterpartyContactLabel: config.counterpartyContactLabel,
        dueDateLabel: config.dueDateLabel,
        companySignatureIndex: config.companySignatureIndex,
        number: "BN-202612-01",
        docDate,
        deliveryDate: docDate,
        paymentTerms: previewCompany.paymentTerms,
        sellerName: "บริษัท ลูกค้าตัวอย่าง จำกัด",
        sellerAddress: "123 ถนนตัวอย่าง กรุงเทพฯ 10110",
        sellerTaxId: "0105555555555",
        sellerPhone: "02-000-0000",
        sellerEmail: "buyer@example.com",
        sellerContact: "ผู้ติดต่อ",
        lines: FIVE_LINES,
        billDiscount: "0",
        includeVat: true,
        remarks: "หมายเหตุตัวอย่าง",
        promptPayQrPng: TINY_PNG,
        customerReferenceNo: "REF-2026-001",
        whtAmount: "0",
        billingIncludedInvoices: [{ docNumber: "IV-202612-01", docDate, amount: "9630.00" }],
      },
      fontBytes(),
    );
    const pages = await pageCount(bytes);
    expect(pages).toBe(1);
  }, 30_000);
});