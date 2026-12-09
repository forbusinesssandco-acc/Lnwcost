import { todayIsoDate } from "@/lib/dates";
import type { PoLaunch } from "@/lib/po/types";

export function blankPoLaunch(docDate = todayIsoDate()): PoLaunch {
  return {
    lockLines: false,
    lockSeller: false,
    docDate,
    includeVat: true,
    billDiscount: "0",
    sellerName: "",
    sellerAddress: "",
    sellerTaxId: "",
    sellerPhone: "",
    sellerMobile: "",
    sellerEmail: "",
    sellerContact: "",
    lines: [],
  };
}

/** เปิดฟอร์มใบเสนอราคาจากหน้าหลัก — ช่องฝั่งคู่ค้าใช้ฟิลด์ seller เหมือน PO */
export function blankQuoteLaunch(docDate = todayIsoDate()): PoLaunch {
  return blankPoLaunch(docDate);
}

export const blankTaxInvoiceLaunch = blankQuoteLaunch;
export function blankDeliveryNoteLaunch(docDate = todayIsoDate()): PoLaunch {
  return { ...blankPoLaunch(docDate), includeVat: false };
}
export const blankInvoiceLaunch = blankQuoteLaunch;
export const blankBillingLaunch = blankQuoteLaunch;
export const blankReceiptLaunch = blankQuoteLaunch;
