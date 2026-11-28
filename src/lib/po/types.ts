export type PoCompany = {
  legalName: string;
  branch: string;
  address: string;
  phone: string;
  taxId: string;
  email: string;
  buyerName: string;
};

export type PoLineInput = {
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  discount: string;
};

/** purchase = เราซื้อ (PO); sales = เราเสนอราคาให้ลูกค้า */
export type PoPartyLayout = "purchase" | "sales";

export type PoDocumentInput = {
  company: PoCompany;
  logoPng: Uint8Array | null;
  signaturePng: Uint8Array | null;
  /** หัวเอกสารบน PDF — ค่าเริ่มต้น「ใบสั่งซื้อ」 */
  docTitle?: string;
  partyLayout?: PoPartyLayout;
  number: string;
  docDate: string;
  deliveryDate: string;
  paymentTerms: string;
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
};

export type PoLaunchLine = PoLineInput & { id: string };

export type PoLaunch = {
  lockLines: boolean;
  lockSeller: boolean;
  docDate: string;
  includeVat: boolean;
  billDiscount: string;
  /** ค่าตั้งต้นช่องหมายเหตุในเอกสาร */
  remarks?: string;
  sellerName: string;
  sellerAddress: string;
  sellerTaxId: string;
  sellerPhone: string;
  sellerEmail: string;
  sellerContact: string;
  /** ชื่อผู้สั่งซื้อเมื่อเปิดจากใบ PO (ค่าตั้งต้นจากตั้งค่าบริษัท) */
  buyerName?: string;
  driveFileId?: string;
  /** เปิดจากใบเสนอราคาในกลุ่มนำเข้า */
  sourceDocId?: string;
  quoteNumber?: string;
  queueId?: string;
  /** rowId ทุกแถวบนใบต้นทาง */
  sourceLineIds?: string[];
  /** จำนวนตามใบเสนอก่อนแก้ใน PO */
  sourceQtyByRowId?: Record<string, string>;
  purchaseState?: "none" | "partial" | "full";
  lines: PoLaunchLine[];
};
