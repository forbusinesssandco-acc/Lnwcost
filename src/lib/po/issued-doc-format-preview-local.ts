import type { ThumbnailShot } from "@/lib/pdf/thumbnail-cache";
import { activeCompanyAccount, requireCompanyAccount } from "@/lib/companies/account-db";

const LS_PREFIX = "lnwcost:fmt-thumb:";

type LocalThumb = { w: number; h: number; b64: string; revision?: string };

export function formatPreviewThumbLsKey(companyId: string, kind: string, layoutId: string): string {
  return `${LS_PREFIX}${requireCompanyAccount()}:${companyId}:${kind}:${layoutId}`;
}

export function readFormatPreviewThumbFromLocal(
  companyId: string,
  kind: string,
  layoutId: string,
  revision: string,
): ThumbnailShot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(formatPreviewThumbLsKey(companyId, kind, layoutId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalThumb;
    if (!parsed.b64 || !parsed.w || !parsed.h) return null;
    if (parsed.revision !== revision) return null;
    return {
      url: `data:image/jpeg;base64,${parsed.b64}`,
      width: parsed.w,
      height: parsed.h,
    };
  } catch {
    return null;
  }
}

export async function writeFormatPreviewThumbToLocal(
  companyId: string,
  kind: string,
  layoutId: string,
  revision: string,
  shot: ThumbnailShot,
  jpeg: Blob,
): Promise<void> {
  if (typeof window === "undefined") return;
  const accountId = requireCompanyAccount();
  const buffer = await jpeg.arrayBuffer();
  if (activeCompanyAccount() !== accountId) return;
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]!);
  const payload: LocalThumb = {
    w: shot.width,
    h: shot.height,
    b64: btoa(binary),
    revision,
  };
  localStorage.setItem(formatPreviewThumbLsKey(companyId, kind, layoutId), JSON.stringify(payload));
}
