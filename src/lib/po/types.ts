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

export type PoDocumentInput = {
  company: PoCompany;
  logoPng: Uint8Array | null;
  number: string;
  docDate: string;
  deliveryDate: string;
  paymentTerms: string;
  sellerName: string;
  sellerAddress: string;
  sellerTaxId: string;
  sellerPhone: string;
  sellerContact: string;
  lines: PoLineInput[];
  billDiscount: string;
  includeVat: boolean;
};

export type PoLaunchLine = PoLineInput & { id: string };

export type PoLaunch = {
  lockLines: boolean;
  lockSeller: boolean;
  docDate: string;
  includeVat: boolean;
  billDiscount: string;
  sellerName: string;
  sellerAddress: string;
  sellerTaxId: string;
  sellerPhone: string;
  sellerContact: string;
  driveFileId?: string;
  lines: PoLaunchLine[];
};
