import type { BillingIncludedInvoice } from "@/lib/po/billing-note";
import type { ListedPartyOffice } from "@/lib/party-branch";

export type PoCompany = {
  legalName: string;
  branch: string;
  address: string;
  phone: string;
  taxId: string;
  email: string;
  buyerName: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
  promptPayId: string;
  quoteValidityText: string;
  quoteDepositTerms: string;
  quoteWorkScope: string;
};

export type PoLineInput = {
  description: string;
  /** รายละเอียด/สเปกใต้ชื่อรายการ — รวมลง description ตอนบันทึก/PDF */
  itemDetail?: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  discount: string;
  /** ใบกำกับภาษี — ชนิดสินค้า/บริการ */
  itemKind?: string;
  /** ใบกำกับภาษี — ประเภทสินค้า/บริการ */
  itemCategory?: string;
};

/** ช่องลายเซ็นท้ายเอกสาร (ป้าย / ชื่อ / รูป) */
export type PoSignatureSlot = {
  label: string;
  name: string;
  signaturePng?: Uint8Array | null;
  /** วันที่ลงนาม — แสดงใต้ชื่อบน PDF */
  signedDate?: string;
};

/** purchase = เราซื้อ (PO); sales = เราเสนอราคาให้ลูกค้า */
export type PoPartyLayout = "purchase" | "sales";

export type PoDocumentInput = {
  company: PoCompany;
  logoPng: Uint8Array | null;
  signaturePng: Uint8Array | null;
  /** รูปแบบหน้า PDF — ดู `issued-doc-layouts.ts` */
  issuedDocLayout?: string;
  /** หัวเอกสารบน PDF — ค่าเริ่มต้น「ใบสั่งซื้อ」 */
  docTitle?: string;
  /** ป้ายลายเซ็นท้ายใบ — ใบกำกับภาษี 2 ช่อง เอกสารอื่น 3 ช่อง */
  signatureLabels?: readonly string[];
  /** ลายเซ็นท้ายใบ — แทน signatureLabels + signaturePng เมื่อกำหนดครบ */
  signatureSlots?: PoSignatureSlot[];
  /** ป้ายผู้ออกเอกสารฝั่งขวา */
  issuerContactLabel?: string;
  /** ป้ายชื่อผู้ประสานงานในคอลัมน์ขวา (เอกสารขาย) */
  counterpartyContactLabel?: string;
  /** ป้ายวันที่รองในบล็อกคู่ค้า (วันส่ง / ครบกำหนดชำระ ฯลฯ) */
  dueDateLabel?: string;
  /** ช่องลายเซ็น 0–2 ที่แสดงลายเซ็นและชื่อผู้ออกจากตั้งค่าบริษัท */
  companySignatureIndex?: 0 | 1 | 2;
  partyLayout?: PoPartyLayout;
  number: string;
  docDate: string;
  deliveryDate: string;
  paymentTerms: string;
  /** เลขอ้างอิง QT/PO ลูกค้า */
  customerReferenceNo?: string;
  sellerName: string;
  sellerAddress: string;
  sellerTaxId: string;
  sellerPhone: string;
  sellerEmail: string;
  sellerContact: string;
  lines: PoLineInput[];
  billDiscount: string;
  includeVat: boolean;
  /** ข้อความใต้ยอดรวมใน PDF (หมายเหตุ) */
  remarks?: string;
  /** ชื่อโปรเจกต์/เรื่อง — ใบเสนอราคาออกเอง */
  projectTitle?: string;
  /** ป้ายฝั่งคู่สัญญา (ลูกค้า / ซัพพลายเออร์) */
  partySectionTitle?: string;
  promptPayQrPng?: Uint8Array | null;
  quoteValidityText?: string;
  quoteDepositTerms?: string;
  quoteWorkScope?: string;
  /** ใบวางบิล — รายการใบแจ้งหนี้ที่นำมารวม */
  billingIncludedInvoices?: BillingIncludedInvoice[];
  /** ใบวางบิล — หัก ณ ที่จ่าย (บาท) */
  whtAmount?: string;
  /** ใบวางบิล — วันนัดรับเช็ค */
  checkPickupDate?: string;
  /** ใบวางบิล — เงื่อนไขเครดิต */
  creditTerms?: string;
  /** ใบวางบิล — วันที่ผู้รับวางบิลลงนาม/รับเอกสาร */
  billingReceivedDate?: string;
  /** ใบกำกับภาษี — เลขที่เล่ม */
  taxInvoiceBookNo?: string;
  /** สาขาผู้ซื้อ/ลูกค้า (มาตรา 86/4) */
  counterpartyBranch?: string;
  /** สาขาผู้ขาย — จุดขาย/ให้บริการตาม ภ.พ.20 (ว่างแล้วใช้สาขาในตั้งค่าบริษัท) */
  issuerBranch?: string;
  /** รหัสสาขาผู้ขาย — กรอกเอง (เช่น 00000 / สนญ.) */
  issuerBranchCode?: string;
  /** รหัสสาขาลูกค้า — กรอกเอง */
  counterpartyBranchCode?: string;
  /** ต้นฉบับ / สำเนา หรือข้อความที่กำหนดเอง */
  documentCopyLabel?: string;
};

export type PoLaunchLine = PoLineInput & { id: string };

/** เอกสารจับในกลุ่มนำเข้า — ดูอ้างอิงขณะออก PO */
export type PoLaunchReferenceDoc = {
  id: string;
  fileName: string;
  mimeType: string;
  docNumber?: string;
  seller?: string;
  sellerBranch?: string;
  sellerBranchCode?: string;
  docType?: "quote" | "bill";
  driveFileId?: string;
};

export type PoLaunch = {
  lockLines: boolean;
  lockSeller: boolean;
  docDate: string;
  includeVat: boolean;
  billDiscount: string;
  /** ค่าตั้งต้นช่องหมายเหตุในเอกสาร */
  remarks?: string;
  projectTitle?: string;
  quoteValidityText?: string;
  quoteDepositTerms?: string;
  quoteWorkScope?: string;
  paymentTerms?: string;
  /** เลขอ้างอิง QT/PO ลูกค้า */
  customerReferenceNo?: string;
  /** วันส่ง / ครบกำหนดชำระ ตามชนิดใบ */
  dueDate?: string;
  billingIncludedInvoices?: BillingIncludedInvoice[];
  whtAmount?: string;
  checkPickupDate?: string;
  creditTerms?: string;
  billingReceivedDate?: string;
  taxInvoiceBookNo?: string;
  counterpartyBranch?: string;
  issuerBranch?: string;
  issuerBranchCode?: string;
  counterpartyBranchCode?: string;
  documentCopyLabel?: string;
  /** วันที่ลายเซ็นท้ายใบ 3 ช่อง — โหลดจากชีตเมื่อเปิดใบเดิม */
  signatureDates?: [string, string, string];
  sellerName: string;
  sellerAddress: string;
  sellerTaxId: string;
  sellerPhone: string;
  /** เบอร์สำรองจากใบเสนอ */
  sellerMobile?: string;
  sellerEmail: string;
  sellerContact: string;
  /** ชื่อผู้ออกเอกสารหลักเมื่อเปิดเอกสาร (ค่าตั้งต้นจากตั้งค่าบริษัท) */
  buyerName?: string;
  driveFileId?: string;
  /** บริษัทผู้ออกใบต้นทาง — ใช้ตอนแปลงเอกสาร */
  companyId?: string;
  /** สาขาจากหัวใบจับ — เลือกใน PO ก่อนขึ้นชีต */
  sellerListedOffices?: ListedPartyOffice[];
  /** เปิดจากใบเสนอราคาในกลุ่มนำเข้า */
  sourceDocId?: string;
  quoteNumber?: string;
  queueId?: string;
  /** rowId ทุกแถวบนใบต้นทาง */
  sourceLineIds?: string[];
  /** จำนวนตามใบเสนอก่อนแก้ใน PO */
  sourceQtyByRowId?: Record<string, string>;
  purchaseState?: "none" | "partial" | "full";
  /** ทุกใบในกลุ่มนำเข้า (เมื่อเปิด PO จากหน้าหลัก) */
  referenceDocs?: PoLaunchReferenceDoc[];
  lines: PoLaunchLine[];
};
