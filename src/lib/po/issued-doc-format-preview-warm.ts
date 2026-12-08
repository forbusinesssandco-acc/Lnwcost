"use client";

import type { IssuedDocKind } from "@/constants/sheets";
import type { CompanyRecord } from "@/lib/companies/store";
import { buildIssuedDocFormatPreviewBlob } from "@/lib/po/build-issued-doc-format-preview-blob";
import {
  readFormatPreviewThumbFromLocal,
  writeFormatPreviewThumbToLocal,
} from "@/lib/po/issued-doc-format-preview-local";
import {
  collectIssuedFormatPreviewRetainRecordIds,
  issuedDocFormatPreviewCacheKey,
  issuedDocFormatPreviewRevision,
  readCachedIssuedDocFormatPreview,
  rememberIssuedDocFormatPreview,
} from "@/lib/po/issued-doc-format-preview";
import {
  purgeIssuedFormatPreviewStore,
  readStoredIssuedFormatPreviewPdf,
  rememberStoredIssuedFormatPreviewPdf,
  rememberStoredIssuedFormatPreviewThumb,
  readStoredIssuedFormatPreviewThumb,
} from "@/lib/po/issued-doc-format-preview-store";
import type { IssuedDocLayoutId } from "@/lib/po/issued-doc-layouts";
import { loadPoFont } from "@/lib/po/pdf";
import { renderPdfThumbnail } from "@/lib/pdf/client-render";
import { getCachedPdfThumbnail, setCachedPdfThumbnail, type ThumbnailShot } from "@/lib/pdf/thumbnail-cache";

async function rasterFormatPreviewThumb(bytes: ArrayBuffer): Promise<{ shot: ThumbnailShot; jpeg: Blob }> {
  const rendered = await renderPdfThumbnail(bytes, 200, 1);
  const jpeg = await new Promise<Blob>((resolve, reject) => {
    rendered.canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("blob"))),
      "image/jpeg",
      0.84,
    );
  });
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("data-url"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("read"));
    reader.readAsDataURL(jpeg);
  });
  return {
    shot: {
      url: dataUrl,
      width: rendered.cssWidth,
      height: rendered.cssHeight,
    },
    jpeg,
  };
}

function hydrateOneThumb(
  companyId: string,
  kind: IssuedDocKind,
  layoutId: IssuedDocLayoutId,
  revision: string,
  thumbKey: string,
): boolean {
  if (getCachedPdfThumbnail(thumbKey)) return true;
  const local = readFormatPreviewThumbFromLocal(companyId, kind, layoutId, revision);
  if (!local) return false;
  setCachedPdfThumbnail(thumbKey, local);
  return true;
}

/** โหลดแคชหรือสร้าง PDF + thumbnail ครั้งเดียว (ฟอนต์โหลดร่วมกัน) */
export async function warmIssuedFormatPreviewCaches(
  company: CompanyRecord,
  kind: IssuedDocKind,
  layoutIds: IssuedDocLayoutId[],
): Promise<void> {
  const revision = issuedDocFormatPreviewRevision(company);
  const entries = layoutIds.map((layoutId) => {
    const cacheKey = issuedDocFormatPreviewCacheKey(company.id, kind, revision, layoutId);
    return { layoutId, cacheKey, thumbKey: `${cacheKey}:p1` };
  });

  for (const { layoutId, thumbKey } of entries) {
    hydrateOneThumb(company.id, kind, layoutId, revision, thumbKey);
  }

  const needsPdf = entries.some(({ cacheKey }) => !readCachedIssuedDocFormatPreview(cacheKey));
  const needsThumb = entries.some(({ thumbKey }) => !getCachedPdfThumbnail(thumbKey));
  if (!needsPdf && !needsThumb) return;

  await Promise.all(
    entries.map(async ({ cacheKey, thumbKey }) => {
      if (!readCachedIssuedDocFormatPreview(cacheKey)) {
        const stored = await readStoredIssuedFormatPreviewPdf(cacheKey).catch(() => null);
        if (stored) rememberIssuedDocFormatPreview(cacheKey, stored);
      }
      if (!getCachedPdfThumbnail(thumbKey)) {
        const stored = await readStoredIssuedFormatPreviewThumb(thumbKey).catch(() => null);
        if (stored) setCachedPdfThumbnail(thumbKey, stored);
      }
    }),
  );

  const stillNeedsPdf = entries.some(({ cacheKey }) => !readCachedIssuedDocFormatPreview(cacheKey));
  const stillNeedsThumb = entries.some(({ thumbKey }) => !getCachedPdfThumbnail(thumbKey));
  if (!stillNeedsPdf && !stillNeedsThumb) return;

  const font = stillNeedsPdf || stillNeedsThumb ? await loadPoFont() : null;

  for (const { layoutId, cacheKey, thumbKey } of entries) {
    try {
      let pdfBlob = readCachedIssuedDocFormatPreview(cacheKey);
      if (!pdfBlob && font) {
        pdfBlob = await buildIssuedDocFormatPreviewBlob(company, kind, layoutId, font);
        rememberIssuedDocFormatPreview(cacheKey, pdfBlob);
        rememberStoredIssuedFormatPreviewPdf(cacheKey, pdfBlob);
      }

      if (getCachedPdfThumbnail(thumbKey) || !pdfBlob) continue;

      const { shot, jpeg } = await rasterFormatPreviewThumb(await pdfBlob.arrayBuffer());
      setCachedPdfThumbnail(thumbKey, shot);
      rememberStoredIssuedFormatPreviewThumb(thumbKey, shot, jpeg);
      await writeFormatPreviewThumbToLocal(company.id, kind, layoutId, revision, shot, jpeg);
    } catch {
      /* shortcut: skip one layout on raster failure, other layout may still show */
    }
  }

  const retain = collectIssuedFormatPreviewRetainRecordIds([company], kind, layoutIds);
  void purgeIssuedFormatPreviewStore(retain).catch(() => undefined);
}

export function hydrateIssuedFormatPreviewThumbsFromLocal(
  company: CompanyRecord,
  kind: IssuedDocKind,
  layoutIds: IssuedDocLayoutId[],
): boolean {
  const revision = issuedDocFormatPreviewRevision(company);
  if (layoutIds.length === 0) return false;
  return layoutIds.every((layoutId) => {
    const cacheKey = issuedDocFormatPreviewCacheKey(company.id, kind, revision, layoutId);
    return hydrateOneThumb(company.id, kind, layoutId, revision, `${cacheKey}:p1`);
  });
}