import type { IssuedDocKind } from "@/constants/sheets";
import { invalidateMarkedDriveFolders } from "@/lib/drive/supplier-quote-folder";
import { issuedKindDriveFolderTitle } from "@/lib/po/issued-doc-labels";

function storageKey(accountId: string, kind: IssuedDocKind): string {
  return `lnwcost:issued-folder:${accountId}:${kind}`;
}

/** โฟลเดอร์ของชนิดเอกสาร จำรหัสในเบราว์เซอร์ เซิร์ฟเวอร์ยืนยันรหัสใน Drive */
export async function ensureIssuedKindFolder(
  accountId: string,
  kind: IssuedDocKind,
  signal?: AbortSignal,
): Promise<{ id: string; url: string; name: string }> {
  const key = accountId ? storageKey(accountId, kind) : "";
  const folderId = key ? localStorage.getItem(key) ?? undefined : undefined;
  const response = await fetch("/api/drive/folder", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, folderId }),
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
  return { id: data.id, url: data.url ?? "", name: data.name ?? issuedKindDriveFolderTitle(kind) };
}
