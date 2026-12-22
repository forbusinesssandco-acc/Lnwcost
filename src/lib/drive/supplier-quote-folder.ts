import {
  SUPPLIER_QUOTE_DRIVE_KIND,
  supplierQuoteFolderTitle,
} from "@/constants/drive-folders";
import { cachedClientFetch, invalidateClientFetch } from "@/lib/sheets/client-fetch-cache";

export type MarkedDriveFolder = { id: string; name: string; kind?: string; url?: string };

const DRIVE_FOLDERS_KEY = "drive:folders";

export function invalidateMarkedDriveFolders(): void {
  invalidateClientFetch(DRIVE_FOLDERS_KEY);
}

/** Marked Drive folders. Home and settings share one read for 20s. */
export function listMarkedDriveFolders(): Promise<MarkedDriveFolder[]> {
  return cachedClientFetch(DRIVE_FOLDERS_KEY, async () => {
    const response = await fetch("/api/drive/folder");
    const data = (await response.json().catch(() => ({}))) as {
      error?: string;
      folders?: MarkedDriveFolder[];
    };
    if (!response.ok) throw new Error(data.error ?? "drive");
    return data.folders ?? [];
  });
}

function storageKey(accountId: string): string {
  return `lnwcost:supplier-quote-folder:${accountId}`;
}

/** โฟลเดอร์ใบเสนอราคาซัพพลายเออร์ — จำรหัสในเบราว์เซอร์ เซิร์ฟเวอร์ยืนยันเครื่องหมายใน Drive */
export async function ensureSupplierQuoteFolder(
  accountId: string,
  signal?: AbortSignal,
): Promise<{ id: string; url: string; name: string }> {
  const key = accountId ? storageKey(accountId) : "";
  const folderId = key ? localStorage.getItem(key) ?? undefined : undefined;
  const response = await fetch("/api/drive/folder", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: SUPPLIER_QUOTE_DRIVE_KIND, folderId }),
    signal,
  });
  const data = (await response.json().catch(() => ({}))) as {
    id?: string;
    url?: string;
    name?: string;
    error?: string;
  };
  if (!response.ok || !data.id) {
    throw new Error(data.error ?? "สร้างโฟลเดอร์ไม่สำเร็จ");
  }
  if (key) localStorage.setItem(key, data.id);
  invalidateMarkedDriveFolders();
  return {
    id: data.id,
    url: data.url ?? "",
    name: data.name ?? supplierQuoteFolderTitle(),
  };
}