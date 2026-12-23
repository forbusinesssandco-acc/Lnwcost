import type { CompanyRecord } from "@/lib/companies/store";
import type { PoCompany } from "@/lib/po/types";

/**
 * สัญญาฟิลด์โปรไฟล์บริษัท — เพิ่ม/ลบคีย์ที่นี่แล้วอัปเดตทุกแถวในตาราง rule `.cursor/rules/company-issued-doc-profile.mdc`
 */

/** ข้อความในฟอร์มแก้ไขบริษัท (`company-settings.tsx`) */
export const COMPANY_PROFILE_FORM_TEXT_KEYS = [
  "legalName",
  "branch",
  "branchCode",
  "branchName",
  "address",
  "phone",
  "taxId",
  "email",
  "buyerName",
  "paymentTerms",
  "bankName",
  "bankAccountNumber",
  "bankAccountName",
  "promptPayId",
  "quoteValidityText",
  "quoteDepositTerms",
  "quoteWorkScope",
] as const satisfies readonly (keyof CompanyRecord)[];

export type CompanyProfileFormTextKey = (typeof COMPANY_PROFILE_FORM_TEXT_KEYS)[number];

export const COMPANY_PROFILE_FORM_LABELS: Record<CompanyProfileFormTextKey, string> = {
  legalName: "ชื่อบริษัท",
  branch: "สาขา",
  branchCode: "รหัสสาขา",
  branchName: "ชื่อสาขา",
  buyerName: "ชื่อผู้ออกเอกสารหลัก",
  address: "ที่อยู่",
  phone: "โทรศัพท์",
  taxId: "เลขประจำตัวผู้เสียภาษี",
  email: "อีเมล",
  paymentTerms: "เงื่อนไขชำระเริ่มต้น",
  bankName: "ธนาคาร",
  bankAccountNumber: "เลขบัญชี",
  bankAccountName: "ชื่อบัญชี",
  promptPayId: "พร้อมเพย์",
  quoteValidityText: "ยืนราคาเริ่มต้น",
  quoteDepositTerms: "มัดจำเริ่มต้น",
  quoteWorkScope: "ขอบเขตงานเริ่มต้น",
};

/** รูปในฟอร์มบริษัท */
export const COMPANY_PROFILE_FORM_BLOB_KEYS = ["logo", "signature", "promptPayQr"] as const satisfies readonly (keyof CompanyRecord)[];

/** ตั้งในแผงรูปแบบเอกสาร ไม่ซ้ำฟอร์มบริษัท */
export const COMPANY_PROFILE_FORMAT_PANEL_KEYS = ["docNumberRules", "issuedDocLayout"] as const satisfies readonly (keyof CompanyRecord)[];

/** คีย์ที่ `poCompanyForPdf` ส่งเข้า `buildPurchaseOrderPdf` */
export const PO_COMPANY_KEYS = [
  "legalName",
  "branch",
  "address",
  "phone",
  "taxId",
  "email",
  "buyerName",
  "bankName",
  "bankAccountNumber",
  "bankAccountName",
  "promptPayId",
  "quoteValidityText",
  "quoteDepositTerms",
  "quoteWorkScope",
] as const satisfies readonly (keyof PoCompany)[];

/** ข้อความที่ `issuedDocFormatPreviewRevision` ต้องรวม (รวม paymentTerms ที่ใช้ในตัวอย่าง) */
export const COMPANY_PROFILE_PREVIEW_TEXT_KEYS = [
  ...PO_COMPANY_KEYS,
  "paymentTerms",
] as const satisfies readonly (keyof CompanyRecord)[];

/** ข้อความซิงก์ชีตผ่าน `companySheetRowPatch` / `buildCompanySyncRow` */
export const COMPANY_PROFILE_SHEET_SYNC_TEXT_KEYS = COMPANY_PROFILE_FORM_TEXT_KEYS;

export const COMPANY_PROFILE_QUOTE_DEFAULT_KEYS = [
  "quoteValidityText",
  "quoteDepositTerms",
  "quoteWorkScope",
] as const satisfies readonly CompanyProfileFormTextKey[];