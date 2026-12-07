"use client";

import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import type { IssuedDocKind } from "@/constants/sheets";
import type { CompanyRecord } from "@/lib/companies/store";
import { issuedDocFormatPreviewRevision } from "@/lib/po/issued-doc-format-preview";
import { readFormatPreviewThumbFromLocal } from "@/lib/po/issued-doc-format-preview-local";
import { readStoredIssuedFormatPreviewThumb } from "@/lib/po/issued-doc-format-preview-store";
import type { IssuedDocLayoutId } from "@/lib/po/issued-doc-layouts";
import {
  getCachedPdfThumbnail,
  setCachedPdfThumbnail,
  subscribePdfThumbnailCache,
  type ThumbnailShot,
} from "@/lib/pdf/thumbnail-cache";

export function useFormatPreviewThumbShot(
  company: CompanyRecord,
  kind: IssuedDocKind,
  layoutId: IssuedDocLayoutId,
  cacheKey: string,
  cacheEpoch: number,
): ThumbnailShot | null {
  const thumbKey = cacheKey ? `${cacheKey}:p1` : "";
  const revision = issuedDocFormatPreviewRevision(company);

  useLayoutEffect(() => {
    if (!thumbKey) return;
    if (getCachedPdfThumbnail(thumbKey)) return;
    const local = readFormatPreviewThumbFromLocal(company.id, kind, layoutId, revision);
    if (local) setCachedPdfThumbnail(thumbKey, local);
  }, [thumbKey, cacheEpoch, company.id, kind, layoutId, revision]);

  useEffect(() => {
    if (!thumbKey || getCachedPdfThumbnail(thumbKey)) return;
    let cancelled = false;
    void readStoredIssuedFormatPreviewThumb(thumbKey).then((stored) => {
      if (cancelled || !stored) return;
      setCachedPdfThumbnail(thumbKey, stored);
    });
    return () => {
      cancelled = true;
    };
  }, [thumbKey, cacheEpoch]);

  const shot = useSyncExternalStore(
    subscribePdfThumbnailCache,
    () => (thumbKey ? getCachedPdfThumbnail(thumbKey) ?? null : null),
    () => null,
  );

  return shot;
}