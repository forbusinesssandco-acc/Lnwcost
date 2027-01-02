import { describe, expect, it } from "vitest";
import { billDiscountForIssuedLines, launchFromQuote } from "@/lib/home-import/launch-from-quote";
import type { QuoteView } from "@/lib/home-import/quote-view";
import { poTotals } from "@/lib/po/money";

describe("billDiscountForIssuedLines", () => {
  it("keeps the amount when every source line is still on the document", () => {
    expect(billDiscountForIssuedLines("500", ["a", "b"], ["a", "b"])).toBe("500");
  });

  it("drops the amount when a source line is missing", () => {
    expect(billDiscountForIssuedLines("500", ["a", "b"], ["a"])).toBe("0");
  });

  it("passes through when there is no quote source list", () => {
    expect(billDiscountForIssuedLines("120", undefined, ["x"])).toBe("120");
  });
});

describe("launchFromQuote", () => {
  it("keeps printed exclusive prices and applies the bill discount once", () => {
    const quote: QuoteView = {
      id: "q1",
      docId: "d1",
      docType: "quote",
      seller: "บริษัท ศุฐิศา จำกัด",
      sellerAddress: "",
      sellerTaxId: "",
      sellerPhone: "",
      sellerMobile: "",
      sellerEmail: "",
      sellerContact: "",
      sellerBranch: "ลาดกระบัง",
      sellerBranchCode: "00001",
      customerBranch: "",
      customerBranchCode: "",
      billDiscount: "88.03",
      vatMode: "exclusive",
      docNumber: "E261022/01",
      referenceNo: "",
      note: "",
      fileName: "qt.pdf",
      mimeType: "application/pdf",
      lines: [
        {
          rowId: "inline-1",
          name: "GREY PVC",
          sku: "",
          spec: "",
          quantity: "2",
          unit: "แผ่น",
          lineAmount: "3,551.40",
          unitPrice: "1,626.34",
          printedUnitPrice: "1775.70",
          discount: "0",
        },
        {
          rowId: "inline-2",
          name: "ค่าบริการจัดส่ง",
          sku: "",
          spec: "",
          quantity: "1",
          unit: "เที่ยว",
          lineAmount: "850.00",
          unitPrice: "778.50",
          printedUnitPrice: "850.00",
          discount: "0",
        },
      ],
      total: 4615.31,
      totalLabel: "4,615.31",
    };
    const launch = launchFromQuote(quote, ["inline-1", "inline-2"], {}, {}, []);
    expect(launch.lockSeller).toBe(true);
    expect(launch.sellerName).toBe("บริษัท ศุฐิศา จำกัด");
    expect(launch.counterpartyBranch).toBe("ลาดกระบัง");
    expect(launch.counterpartyBranchCode).toBe("00001");
    expect(launch.lines.map((line) => line.unitPrice)).toEqual(["1775.70", "850.00"]);
    expect(launch.billDiscount).toBe("88.03");
    const totals = poTotals(
      launch.lines.map((line) => ({
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        discount: line.discount,
      })),
      launch.billDiscount,
      launch.includeVat,
    );
    expect(totals.net).toBe("4615.31");
  });

  it("defaults HQ branch code to 00000", () => {
    const quote: QuoteView = {
      id: "q2",
      docId: "d2",
      docType: "quote",
      seller: "หจก.ทดสอบ",
      sellerAddress: "",
      sellerTaxId: "",
      sellerPhone: "",
      sellerMobile: "",
      sellerEmail: "",
      sellerContact: "",
      sellerBranch: "สำนักงานใหญ่",
      sellerBranchCode: "",
      customerBranch: "",
      customerBranchCode: "",
      billDiscount: "0",
      vatMode: "exclusive",
      docNumber: "QT-HQ",
      referenceNo: "",
      note: "",
      fileName: "qt.pdf",
      mimeType: "application/pdf",
      lines: [
        {
          rowId: "1",
          name: "item",
          sku: "",
          spec: "",
          quantity: "1",
          unit: "ชิ้น",
          lineAmount: "100",
          unitPrice: "100",
          printedUnitPrice: "100",
          discount: "0",
        },
      ],
      total: 100,
      totalLabel: "100",
    };
    const launch = launchFromQuote(quote, ["1"], {}, {}, []);
    expect(launch.counterpartyBranch).toBe("สำนักงานใหญ่");
    expect(launch.counterpartyBranchCode).toBe("00000");
  });

  it("carries listed offices from the quote for branch picking in PO", () => {
    const offices = [
      { branch: "สำนักงานใหญ่", branchCode: "00000", address: "HQ addr" },
      { branch: "สาขาชลบุรี", branchCode: "", address: "Chon addr" },
    ];
    const quote: QuoteView = {
      id: "q2",
      docId: "d2",
      docType: "quote",
      seller: "บริษัท ศุฐิศา จำกัด",
      sellerAddress: "HQ addr",
      sellerTaxId: "",
      sellerPhone: "",
      sellerMobile: "",
      sellerEmail: "",
      sellerContact: "",
      sellerBranch: "สำนักงานใหญ่",
      sellerBranchCode: "00000",
      sellerListedOffices: offices,
      customerBranch: "",
      customerBranchCode: "",
      billDiscount: "0",
      vatMode: "exclusive",
      docNumber: "QT-2",
      referenceNo: "",
      note: "",
      fileName: "qt.pdf",
      mimeType: "application/pdf",
      lines: [
        {
          rowId: "1",
          name: "item",
          sku: "",
          spec: "",
          quantity: "1",
          unit: "ชิ้น",
          lineAmount: "100",
          unitPrice: "100",
          printedUnitPrice: "100",
          discount: "0",
        },
      ],
      total: 100,
      totalLabel: "100",
    };
    const launch = launchFromQuote(quote, ["1"], {}, {}, []);
    expect(launch.sellerListedOffices).toEqual(offices);
  });
});