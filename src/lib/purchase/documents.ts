import type { CompanyRecord } from "@/lib/companies/store";
import { companyIssuerNameForKind } from "@/lib/po/doc-number-rules";
import { allocateCompanyDocNumber } from "@/lib/companies/issued-numbers";
import type { PoDocumentInput, PoLineInput } from "@/lib/po/types";
import { formatPurchaseBundleFolderName } from "@/lib/drive/files";

export function defaultCompany(companies: CompanyRecord[]): CompanyRecord | null {
  return companies.find((row) => row.isDefault) ?? companies[0] ?? null;
}

export function reservePoNumber(
  existingNumbers: string[],
  purchaseDate: string,
  company?: CompanyRecord | null,
): string {
  return allocateCompanyDocNumber(company ?? ({} as CompanyRecord), "po", existingNumbers, purchaseDate);
}

export function purchaseBundleFolderName(poNumber: string, supplier: string, quoteNumber: string): string {
  return formatPurchaseBundleFolderName(poNumber, supplier, quoteNumber);
}

export function poDocumentInput(
  company: CompanyRecord,
  options: {
    number: string;
    docDate: string;
    includeVat: boolean;
    billDiscount: string;
    sellerName: string;
    sellerAddress: string;
    sellerTaxId: string;
    sellerPhone: string;
    sellerEmail?: string;
    sellerContact: string;
    logo: Uint8Array | null;
    signature?: Uint8Array | null;
    lines: PoLineInput[];
    paymentTerms?: string;
    deliveryDate?: string;
    buyerName?: string;
    remarks?: string;
  },
): PoDocumentInput {
  const buyerName = options.buyerName?.trim() || companyIssuerNameForKind(company, "po");
  return {
    company: {
      legalName: company.legalName,
      branch: company.branch,
      address: company.address,
      phone: company.phone,
      taxId: company.taxId,
      email: company.email,
      buyerName,
    },
    logoPng: options.logo,
    signaturePng: options.signature ?? null,
    number: options.number,
    docDate: options.docDate,
    deliveryDate: options.deliveryDate ?? "",
    paymentTerms: options.paymentTerms ?? company.paymentTerms,
    sellerName: options.sellerName,
    sellerAddress: options.sellerAddress,
    sellerTaxId: options.sellerTaxId,
    sellerPhone: options.sellerPhone,
    sellerEmail: options.sellerEmail?.trim() ?? "",
    sellerContact: options.sellerContact,
    lines: options.lines,
    billDiscount: options.billDiscount,
    includeVat: options.includeVat,
    remarks: options.remarks,
  };
}
