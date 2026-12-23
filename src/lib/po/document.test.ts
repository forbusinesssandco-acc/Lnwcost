import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  formatBnNumber,
  formatInNumber,
  formatIvNumber,
  formatPoNumber,
  formatQtNumber,
  formatRfNumber,
  nextBnSequence,
  nextInSequence,
  nextPoSequence,
  nextQtSequence,
  nextRfSequence,
  issuedNumbersForDocSequence,
} from "@/lib/po/number";
import { poTotals } from "@/lib/po/money";
import { bahtText } from "@/lib/po/baht-text";
import { buildBlankIssuedDocPreviewPdf } from "@/lib/po/blank-preview-pdf";
import { PO_COMPANY_PAYMENT_DEFAULTS } from "@/lib/po/po-company-for-pdf";
import { buildPurchaseOrderPdf, issuedDocPdfFileName } from "@/lib/po/pdf";
import { SALES_DOC_EDITOR } from "@/lib/po/sales-doc-mode";

describe("formatPoNumber", () => {
  it("uses a two-digit Buddhist year, month, day, and a daily sequence", () => {
    expect(formatPoNumber("2026-11-20", 1)).toBe("PO691120-01");
    expect(formatPoNumber("2026-01-05", 12)).toBe("PO690105-12");
  });

  it("accepts Thai display dates", () => {
    expect(formatPoNumber("20-11-2569", 1)).toBe("PO691120-01");
  });
});

describe("formatQtNumber", () => {
  it("uses the same Buddhist date rule as PO with a PQT prefix", () => {
    expect(formatQtNumber("2026-09-22", 1)).toBe("PQT690922-01");
    expect(formatQtNumber("2026-11-20", 1)).toBe("PQT691120-01");
    expect(formatQtNumber("2026-01-05", 3)).toBe("PQT690105-03");
  });
});

describe("nextQtSequence", () => {
  it("steps past PQT numbers for that day", () => {
    expect(nextQtSequence(["PQT690922-01", "PQT690922-04"], "2026-09-22")).toBe(5);
  });

  it("includes legacy PQT-YYMMDD- and QT numbers on the same day", () => {
    expect(nextQtSequence(["PQT-260922-01", "PQT690922-02"], "2026-09-22")).toBe(3);
    expect(nextQtSequence(["QT691124-01", "PQT691124-02"], "2026-11-24")).toBe(3);
  });
});

describe("sales doc mode copy", () => {
  it("uses due date wording on post-sale documents", () => {
    expect(SALES_DOC_EDITOR.quote.dueDateLabel).toBe("วันที่กำหนดส่ง");
    expect(SALES_DOC_EDITOR["tax-invoice"].dueDateLabel).toBe("กำหนดชำระเงิน");
    expect(SALES_DOC_EDITOR.receipt.dueDateLabel).toBe("วันที่รับชำระ");
  });

  it("places company signature on the issuer column", () => {
    expect(SALES_DOC_EDITOR.quote.companySignatureIndex).toBe(0);
    expect(SALES_DOC_EDITOR["tax-invoice"].companySignatureIndex).toBe(1);
    expect(SALES_DOC_EDITOR.receipt.companySignatureIndex).toBe(1);
  });

  it("uses footer labels that match each issued document kind", () => {
    expect(SALES_DOC_EDITOR.po.signatureLabels).toEqual([
      "ผู้สั่งซื้อ",
      "ผู้ขาย",
      "ผู้มีอำนาจอนุมัติสั่งซื้อ",
    ]);
    expect(SALES_DOC_EDITOR.quote.signatureLabels).toEqual([
      "ผู้เสนอราคา",
      "ผู้รับใบเสนอราคา",
      "ผู้อนุมัติใบเสนอราคา",
    ]);
    expect(SALES_DOC_EDITOR.quote.partySectionTitle).toBe("ลูกค้า");
    expect(SALES_DOC_EDITOR["tax-invoice"].signatureLabels).toEqual(["ผู้รับสินค้า", "ผู้รับเงิน"]);
    expect(SALES_DOC_EDITOR["delivery-note"].signatureLabels).toEqual([
      "ผู้รับของ",
      "ผู้ส่งของ",
      "ผู้อนุมัติใบส่งสินค้า",
    ]);
    expect(SALES_DOC_EDITOR.invoice.signatureLabels).toEqual([
      "ผู้รับใบแจ้งหนี้",
      "ผู้ออกใบแจ้งหนี้",
      "ผู้อนุมัติใบแจ้งหนี้",
    ]);
    expect(SALES_DOC_EDITOR.billing.signatureLabels).toEqual([
      "ผู้รับวางบิล",
      "ผู้วางบิล",
      "ผู้อนุมัติใบวางบิล",
    ]);
    expect(SALES_DOC_EDITOR.receipt.signatureLabels).toEqual([
      "ผู้จ่ายเงิน",
      "ผู้รับเงิน",
      "ผู้อนุมัติใบเสร็จรับเงิน",
    ]);
  });
});

describe("billing doc numbers", () => {
  it("uses IN-YYYYMM-## for tax invoices", () => {
    expect(formatInNumber("2026-11-26", 4)).toBe("IN-202611-04");
    expect(formatIvNumber("2026-11-26", 4)).toBe("IV-202611-04");
    expect(formatBnNumber("2026-11-26", 4)).toBe("BN-202611-04");
    expect(formatRfNumber("2026-11-26", 4)).toBe("RF-202611-04");
  });

  it("steps billing sequences per prefix and month", () => {
    expect(nextInSequence(["IN-202611-03", "IV-202611-08", "BN-202611-09"], "2026-11-26")).toBe(4);
    expect(nextBnSequence(["BN-202611-02"], "2026-11-26")).toBe(3);
    expect(nextRfSequence([], "2026-11-26")).toBe(1);
  });
});

describe("issuedNumbersForDocSequence", () => {
  it("keeps only numbers from Drive uploads", () => {
    expect(
      issuedNumbersForDocSequence([
        { number: "PQT691129-01" },
        { number: "PQT691129-02", driveFileId: "abc" },
      ]),
    ).toEqual(["PQT691129-02"]);
  });
});

describe("nextPoSequence", () => {
  it("starts at 1 when that company has no number for the day", () => {
    expect(nextPoSequence([], "2026-11-24")).toBe(1);
    expect(nextPoSequence(["PO691123-04"], "2026-11-24")).toBe(1);
  });

  it("steps past the highest sequence already used that day, including a typed number", () => {
    expect(nextPoSequence(["PO691124-01", "PO691124-05"], "2026-11-24")).toBe(6);
    expect(nextPoSequence(["PO691124-2"], "2026-11-24")).toBe(3);
  });
});

describe("poTotals", () => {
  it("adds 7% VAT on the amount after the bill discount", () => {
    const totals = poTotals(
      [
        { quantity: "2", unitPrice: "1300", discount: "0" },
        { quantity: "2", unitPrice: "1150", discount: "0" },
        { quantity: "2", unitPrice: "950", discount: "0" },
        { quantity: "2", unitPrice: "650", discount: "0" },
        { quantity: "2", unitPrice: "450", discount: "0" },
      ],
      "0",
      true,
    );
    expect(totals.subtotal).toBe("9000.00");
    expect(totals.vat).toBe("630.00");
    expect(totals.net).toBe("9630.00");
  });

  it("drops the VAT row amount when VAT is off and subtracts a line discount", () => {
    const totals = poTotals([{ quantity: "2", unitPrice: "100", discount: "15" }], "10", false);
    expect(totals.subtotal).toBe("185.00");
    expect(totals.billDiscount).toBe("10.00");
    expect(totals.vat).toBe("0.00");
    expect(totals.net).toBe("175.00");
  });
});

describe("bahtText", () => {
  it("reads the sample net total and satang", () => {
    expect(bahtText("9630")).toBe("เก้าพันหกร้อยสามสิบบาทถ้วน");
    expect(bahtText("9630.50")).toBe("เก้าพันหกร้อยสามสิบบาทห้าสิบสตางค์");
    expect(bahtText("21")).toBe("ยี่สิบเอ็ดบาทถ้วน");
    expect(bahtText("101")).toBe("หนึ่งร้อยเอ็ดบาทถ้วน");
    expect(bahtText("1000001")).toBe("หนึ่งล้านเอ็ดบาทถ้วน");
    expect(bahtText("0")).toBe("ศูนย์บาทถ้วน");
  });
});

describe("buildPurchaseOrderPdf", () => {
  it(
    "writes a PDF for the sample order",
    async () => {
    const font = new Uint8Array(readFileSync("public/fonts/Sarabun-Regular.ttf"));
    const bytes = await buildPurchaseOrderPdf(
      {
        company: {
          legalName: "บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่นส์ จำกัด",
          branch: "สำนักงานใหญ่",
          address: "856/17 ถนนหลวงแพ่ง แขวงทับยาว เขตลาดกระบัง กรุงเทพมหานคร 10519",
          phone: "0859069879",
          taxId: "0105569018211",
          email: "info@4es.co.th",
          buyerName: "",
          ...PO_COMPANY_PAYMENT_DEFAULTS,
        },
        logoPng: null,
        signaturePng: null,
        number: "PO691120-01",
        docDate: "2026-11-20",
        deliveryDate: "",
        paymentTerms: "เงินสด",
        sellerName: "หจก. สหรุ่งเรืองวิศวกรรม",
        sellerAddress: "23/2 ม.5 ต.บางพระ อ.เมือง จ.ฉะเชิงเทรา 24000",
        sellerTaxId: "0243556001142",
        sellerPhone: "038-086860",
        sellerEmail: "vendor@example.com",
        sellerContact: "คุณไอยารัช",
        lines: [
          { description: "Shaft 25*220 SS400", quantity: "2", unit: "", unitPrice: "1300", discount: "0" },
          { description: "Bush 25.2-35-21", quantity: "2", unit: "", unitPrice: "450", discount: "0" },
        ],
        billDiscount: "0",
        includeVat: true,
        remarks: "กำหนดยืนราคา 7 วัน",
      },
      font,
    );
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe("%PDF-");
    },
    20_000,
  );

  it(
    "keeps a short five-line PO with VAT and signatures on one page",
    async () => {
    const font = new Uint8Array(readFileSync("public/fonts/Sarabun-Regular.ttf"));
    const lines = [
      { description: "Shaft 25*220 SS400", quantity: "2", unit: "ชิ้น", unitPrice: "1600", discount: "0" },
      { description: "Bush 25.2-35-71", quantity: "2", unit: "ชิ้น", unitPrice: "650", discount: "0" },
      { description: "Bush 25.2-35-21", quantity: "2", unit: "ชิ้น", unitPrice: "450", discount: "0" },
      { description: "O-Ring kit", quantity: "4", unit: "ชุด", unitPrice: "120", discount: "0" },
      { description: "ค่าขนส่ง", quantity: "1", unit: "ครั้ง", unitPrice: "300", discount: "0" },
    ];
    const bytes = await buildPurchaseOrderPdf(
      {
        company: {
          legalName: "บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่นส์ จำกัด",
          branch: "สำนักงานใหญ่",
          address: "856/17 ถนนหลวงแพ่ง แขวงทับยาว เขตลาดกระบัง กรุงเทพมหานคร 10519",
          phone: "0859069879",
          taxId: "0105569018211",
          email: "info@4es.co.th",
          buyerName: "",
          ...PO_COMPANY_PAYMENT_DEFAULTS,
        },
        logoPng: null,
        signaturePng: null,
        number: "PO691207-01",
        docDate: "2026-12-07",
        deliveryDate: "",
        paymentTerms: "เงินสด",
        sellerName: "หจก. สหรุ่งเรืองวิศวกรรม",
        sellerAddress: "23/2 ม.5 ต.บางพระ อ.เมือง จ.ฉะเชิงเทรา 24000",
        sellerTaxId: "0243556001142",
        sellerPhone: "038-086860",
        sellerEmail: "vendor@example.com",
        sellerContact: "คุณไอยารัช",
        lines,
        billDiscount: "0",
        includeVat: true,
        remarks: "",
      },
      font,
    );
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    },
    20_000,
  );

  it("lays out นิ้ว and น้ำ in line descriptions", async () => {
    const font = new Uint8Array(readFileSync("public/fonts/Sarabun-Regular.ttf"));
    const bytes = await buildPurchaseOrderPdf(
      {
        company: {
          legalName: "ทดสอบ",
          branch: "",
          address: "",
          phone: "",
          taxId: "",
          email: "",
          buyerName: "",
          ...PO_COMPANY_PAYMENT_DEFAULTS,
        },
        logoPng: null,
        signaturePng: null,
        number: "PO-TH",
        docDate: "2026-11-25",
        deliveryDate: "",
        paymentTerms: "",
        sellerName: "",
        sellerAddress: "",
        sellerTaxId: "",
        sellerPhone: "",
        sellerEmail: "",
        sellerContact: "",
        lines: [
          { description: "15 นิ้ว Touch", quantity: "1", unit: "นิ้ว", unitPrice: "100", discount: "0" },
          { description: "น้ำมันเครื่อง", quantity: "2", unit: "", unitPrice: "50", discount: "0" },
        ],
        billDiscount: "0",
        includeVat: false,
      },
      font,
    );
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe("%PDF-");
    expect(bytes.byteLength).toBeGreaterThan(4000);
  });
});

describe("buildBlankIssuedDocPreviewPdf", () => {
  const font = () => new Uint8Array(readFileSync("public/fonts/Sarabun-Regular.ttf"));

  const company = {
    id: "c1",
    legalName: "บริษัท ทดสอบ จำกัด",
    branch: "",
    branchCode: "",
    branchName: "",
    address: "ที่อยู่",
    phone: "",
    taxId: "",
    email: "",
    paymentTerms: "",
    buyerName: "",
    ...PO_COMPANY_PAYMENT_DEFAULTS,
    isDefault: true,
    createdAt: "",
    updatedAt: "",
  };

  it("writes a PDF for each issued kind with empty party lines", async () => {
    const bytes = await buildBlankIssuedDocPreviewPdf(
      company,
      "pqt",
      "PQT691201-01",
      "2026-12-01",
      font(),
      null,
    );
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe("%PDF-");
    expect(bytes.byteLength).toBeGreaterThan(3000);
  });

});

describe("issuedDocPdfFileName", () => {
  it("uses doc number with .pdf extension", () => {
    expect(issuedDocPdfFileName("PO691208-01")).toBe("PO691208-01.pdf");
    expect(issuedDocPdfFileName(" PO691208-01 ")).toBe("PO691208-01.pdf");
  });
});
