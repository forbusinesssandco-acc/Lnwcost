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
    sellerContact: "",
    lines: [
      {
        id: crypto.randomUUID(),
        description: "",
        quantity: "1",
        unit: "",
        unitPrice: "",
        discount: "0",
      },
    ],
  };
}
