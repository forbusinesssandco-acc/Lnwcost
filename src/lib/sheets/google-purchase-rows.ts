import { TAB_NAMES } from "@/constants/sheets";
import { readValues } from "@/lib/sheets/google-sheets-client";
import { tableRows } from "@/lib/sheets/google-workbook-core";

export type PurchasePoRow = {
  purchaseId: string;
  poNumber: string;
  folderUrl: string;
  supplierName: string;
  purchasedAt: string;
  createdAt: string;
};

/** สั่งซื้อจากใบเสนอราคา — มีเลข PO + โฟลเดอร์ Drive แต่ยังไม่มีแถว issued */
export async function readPurchasePoRows(token: string, spreadsheetId: string): Promise<PurchasePoRow[]> {
  const rows = tableRows(await readValues(token, spreadsheetId, TAB_NAMES.purchases));
  return rows
    .map((row) => ({
      purchaseId: (row.purchase_id ?? "").trim(),
      poNumber: (row.po_number ?? "").trim(),
      folderUrl: (row.folder_url ?? "").trim(),
      supplierName: (row.supplier_name ?? "").trim(),
      purchasedAt: (row.purchased_at ?? "").trim(),
      createdAt: (row.created_at ?? "").trim(),
    }))
    .filter((row) => row.poNumber && row.folderUrl);
}
