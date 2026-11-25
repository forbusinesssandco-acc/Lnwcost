import { matchesCompany, type CompanyIdentity } from "@/lib/companies/own-party";
import type { DraftDocument } from "@/types/procurement";

export type SellerParty = {
  name: string;
  address: string;
  taxId: string;
  phone: string;
  contact: string;
};

/** ชื่อไฟล์ เลขที่เอกสาร หรือรหัสแบบ PO691120-01 ไม่ใช่ชื่อผู้ขาย */
export function isPoorSupplierLabel(value: string, draft: DraftDocument, fileName?: string): boolean {
  const text = value.trim();
  if (!text) return true;
  if (fileName && text.localeCompare(fileName.trim(), undefined, { sensitivity: "accent" }) === 0) return true;
  if (draft.docNumber && text === draft.docNumber.trim()) return true;
  if (/\.(pdf|png|jpe?g|xlsx?|csv|docx?)$/i.test(text)) return true;
  if (/^(?:PO|QT|QUO|INV)[\w.-]*$/i.test(text) && !/บริษัท|จำกัด|ห้าง/i.test(text)) return true;
  return false;
}

export function resolveSellerParty(draft: DraftDocument, fileName?: string, companies: CompanyIdentity[] = []): SellerParty {
  let name = draft.supplierName.trim();
  if (isPoorSupplierLabel(name, draft, fileName)) name = "";
  if (name && companies.length && matchesCompany(name, draft.sellerTaxId ?? "", companies)) {
    const tax = (draft.sellerTaxId ?? "").trim();
    if (!tax || matchesCompany("", tax, companies)) name = "";
  }

  let address = draft.sellerAddress?.trim() ?? "";
  let taxId = draft.sellerTaxId?.trim() ?? "";
  let phone = draft.sellerPhone?.trim() || draft.sellerMobile?.trim() || "";
  const contact = draft.salesperson?.trim() ?? "";

  if (!name) {
    for (const payment of draft.payments ?? []) {
      const candidate = payment.accountName?.trim() ?? "";
      if (candidate && !isPoorSupplierLabel(candidate, draft, fileName)) {
        name = candidate;
        break;
      }
    }
  }

  const customerName = (draft.customerName ?? "").trim();
  if (!name && customerName && !isPoorSupplierLabel(customerName, draft, fileName)) {
    const customerOwn = companies.length > 0 && matchesCompany(customerName, draft.customerTaxId ?? "", companies);
    if (!customerOwn) {
      name = customerName;
      if (!address) address = draft.customerAddress?.trim() ?? "";
      if (!taxId) taxId = draft.customerTaxId?.trim() ?? "";
      if (!phone) phone = draft.customerPhone?.trim() ?? "";
    }
  }

  if (companies.length && taxId && matchesCompany("", taxId, companies)) taxId = "";

  return { name, address, taxId, phone, contact };
}

export function displaySellerName(party: SellerParty): string {
  return party.name || "ไม่ระบุผู้ขาย";
}