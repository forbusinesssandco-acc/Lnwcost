import type { DraftDocument } from "@/types/procurement";

export type CompanyIdentity = {
  legalName: string;
  taxId: string;
};

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

function partyKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/บริษัท|ห้างหุ้นส่วน|จำกัด|\(มหาชน\)|มหาชน/g, "")
    .replace(/\s+/g, "");
}

export function matchesCompany(name: string, taxId: string, companies: CompanyIdentity[]): boolean {
  const tax = digits(taxId);
  const key = partyKey(name);
  return companies.some((company) => {
    const companyKey = partyKey(company.legalName);
    const nameHit = key.length >= 4 && companyKey.length >= 4 && key === companyKey;
    if (nameHit) return true;
    const companyTax = digits(company.taxId);
    const taxHit = tax.length === 13 && companyTax.length === 13 && tax === companyTax;
    // เลขภาษีอย่างเดียวยังไม่พอเมื่อชื่อเป็นคนละนิติบุคคล (ใบสั่งซื้อออกเองมักใส่เลขเราในช่องผู้ขาย)
    return taxHit && key.length < 4;
  });
}

function recoverVendorName(draft: DraftDocument, companies: CompanyIdentity[]): string {
  for (const payment of draft.payments ?? []) {
    const name = payment.accountName?.trim() ?? "";
    if (name && !matchesCompany(name, "", companies)) return name;
  }
  return "";
}

function pickCustomerVendor(draft: DraftDocument, companies: CompanyIdentity[]): string {
  const name = (draft.customerName ?? "").trim();
  if (!name || matchesCompany(name, draft.customerTaxId ?? "", companies)) return "";
  return name;
}

function clearSeller(draft: DraftDocument): void {
  draft.supplierName = "";
  draft.sellerAddress = "";
  draft.sellerTaxId = "";
  draft.sellerPhone = "";
  draft.sellerMobile = "";
  draft.sellerEmail = "";
  draft.sellerWebsite = "";
}

/** บริษัทในหน้าตั้งค่าคือผู้ซื้อ ไม่บันทึกเป็นซัพพลายเออร์ ถ้าอีกฝั่งเป็นคนละบริษัท ให้ใช้ฝั่งนั้นเป็นผู้ขาย */
export function detachOwnCompany(draft: DraftDocument, companies: CompanyIdentity[]): DraftDocument {
  if (companies.length === 0) return draft;
  const next: DraftDocument = { ...draft, lines: draft.lines, payments: draft.payments?.map((payment) => ({ ...payment })) };
  const sellerOwn = matchesCompany(next.supplierName, next.sellerTaxId ?? "", companies);
  const buyerOwn = matchesCompany(next.customerName ?? "", next.customerTaxId ?? "", companies);
  if (!sellerOwn && !buyerOwn) return draft;
  if (sellerOwn && (next.customerName ?? "").trim() && !buyerOwn) {
    next.supplierName = next.customerName ?? "";
    next.sellerAddress = next.customerAddress ?? "";
    next.sellerTaxId = next.customerTaxId ?? "";
    next.sellerPhone = next.customerPhone ?? "";
    next.sellerMobile = "";
    next.sellerEmail = next.customerEmail ?? "";
    next.sellerWebsite = "";
    next.customerName = "";
    next.customerAddress = "";
    next.customerTaxId = "";
    next.customerPhone = "";
    next.customerEmail = "";
    return next;
  }
  if (sellerOwn) {
    const vendorTax = (next.sellerTaxId ?? "").trim();
    const taxIsOwn = Boolean(vendorTax && matchesCompany("", vendorTax, companies));
    const recovered = recoverVendorName(next, companies) || pickCustomerVendor(next, companies);
    if (recovered) {
      next.supplierName = recovered;
      if (taxIsOwn) next.sellerTaxId = "";
    } else if (vendorTax && !taxIsOwn) {
      next.supplierName = "";
    } else {
      clearSeller(next);
    }
  }
  if (buyerOwn) {
    next.customerName = "";
    next.customerAddress = "";
    next.customerTaxId = "";
    next.customerPhone = "";
    next.customerEmail = "";
  }
  return next;
}
