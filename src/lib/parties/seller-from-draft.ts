import { UNKNOWN_SUPPLIER_LABEL } from "@/constants/supplier-display";
import { matchesCompany, type CompanyIdentity } from "@/lib/companies/own-party";
import {
  cleanPartyAddress,
  normalizeThaiPartyOcr,
  normalizeThaiPersonOcr,
  stripSalesDepartmentLabel,
} from "@/lib/parse/document-facts";
import { isThaiBahtAmountWords } from "@/lib/po/baht-text";
import type { DraftDocument } from "@/types/procurement";

export type SellerParty = {
  name: string;
  address: string;
  taxId: string;
  phone: string;
  phoneAlt: string;
  contact: string;
};

/** Keep only the contact person. Delivery lead time and payment terms belong elsewhere. */
export function contactPersonOnly(raw: string): string {
  let text = raw.replace(/\s+/g, " ").trim();
  if (!text || isThaiBahtAmountWords(text)) return "";
  text = text.split(/\s*(?:ระยะเวลาจัดส่ง|วันที่กำหนดส่ง|กำหนดส่ง|เงื่อนไข(?:การ)?ชำระ(?:เงิน)?)\s*[:：]?/)[0] ?? "";
  text = text.replace(/[:：,.\s]+$/, "").trim();
  if (/^(?:จัดส่ง|ชำระ|เครดิต|หลังได้รับ|ฝ่ายขาย|ฝ่\s*ายขาย)/.test(text)) return "";
  return text.slice(0, 80);
}

/** ชื่อไฟล์ เลขที่เอกสาร หรือรหัสแบบ PO691120-01 ไม่ใช่ชื่อผู้ขาย */
export function isPoorSupplierLabel(value: string, draft: DraftDocument, fileName?: string): boolean {
  const text = value.trim();
  if (!text) return true;
  if (fileName && text.localeCompare(fileName.trim(), undefined, { sensitivity: "accent" }) === 0) return true;
  if (draft.docNumber && text === draft.docNumber.trim()) return true;
  if (/\.(pdf|png|jpe?g|xlsx?|csv|docx?)$/i.test(text)) return true;
  if (/^(?:PO|PQT|QT|QUO|INV)[\w.-]*$/i.test(text) && !/บริษัท|จำกัด|ห้าง/i.test(text)) return true;
  if (/^(?:ผู้สั่งซื้อ|ผู้ขาย|ซัพพลายเออร์|ผู้มีอำนาจ.*|ผู้อนุมัติ.*)$/.test(text)) return true;
  return false;
}

export function resolveSellerParty(draft: DraftDocument, fileName?: string, companies: CompanyIdentity[] = []): SellerParty {
  let name = draft.supplierName.trim();
  if (isPoorSupplierLabel(name, draft, fileName)) name = "";
  if (name && companies.length && matchesCompany(name, draft.sellerTaxId ?? "", companies)) {
    const tax = (draft.sellerTaxId ?? "").trim();
    if (!tax || matchesCompany("", tax, companies)) name = "";
  }

  let address = cleanPartyAddress(draft.sellerAddress?.trim() ?? "");
  let taxId = draft.sellerTaxId?.trim() ?? "";
  let phone = draft.sellerPhone?.trim() ?? "";
  let phoneAlt = draft.sellerMobile?.trim() ?? "";
  if (!phone && phoneAlt) {
    phone = phoneAlt;
    phoneAlt = "";
  }
  const contact = contactPersonOnly(
    stripSalesDepartmentLabel(normalizeThaiPersonOcr(draft.salesperson ?? "")),
  );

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

  return {
    name: normalizeThaiPartyOcr(name),
    address,
    taxId,
    phone,
    phoneAlt,
    contact,
  };
}

export function displaySellerName(party: SellerParty): string {
  return party.name || UNKNOWN_SUPPLIER_LABEL;
}