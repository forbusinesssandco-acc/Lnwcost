"use client";

import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import type { IssuedDocKind } from "@/constants/sheets";
import type { CompanyRecord } from "@/lib/companies/store";
import {
  issuedDocFormatPreviewCacheKey,
  issuedDocFormatPreviewRevision,
  readCachedIssuedDocFormatPreview,
  rememberIssuedDocFormatPreview,
} from "@/lib/po/issued-doc-format-preview";
import { readStoredIssuedFormatPreviewPdf } from "@/lib/po/issued-doc-format-preview-store";
import type { IssuedDocLayoutId } from "@/lib/po/issued-doc-layouts";
import { getCachedPdfThumbnail } from "@/lib/pdf/thumbnail-cache";

export function useIssuedDocPreviewBlob(
  company: CompanyRecord | null,
  kind: IssuedDocKind,
  layoutId: IssuedDocLayoutId,
  enabled = true,
  cacheEpoch = 0,
): { blob: Blob | null; cacheKey: string; loading: boolean; failed: boolean } {
  const companyId = company?.id ?? "";
  const companyRevision = company ? issuedDocFormatPreviewRevision(company) : "";

  const cacheKey = useMemo(() => {
    if (!companyId) return "";
    return issuedDocFormatPreviewCacheKey(companyId, kind, companyRevision, layoutId);
  }, [companyId, companyRevision, kind, layoutId]);

  const thumbKey = cacheKey ? `${cacheKey}:p1` : "";

  const [blob, setBlob] = useState<Blob | null>(null);
  const [failed, setFailed] = useState(false);

  useLayoutEffect(() => {
    if (!enabled || !cacheKey) {
      queueMicrotask(() => {
        setBlob(null);
        setFailed(false);
      });
      return;
    }
    const cached = readCachedIssuedDocFormatPreview(cacheKey);
    queueMicrotask(() => {
      setBlob(cached ?? null);
      setFailed(false);
    });
  }, [cacheKey, enabled, cacheEpoch]);

  useEffect(() => {
    if (!enabled || !cacheKey || readCachedIssuedDocFormatPreview(cacheKey)) return;

    let cancelled = false;
    void readStoredIssuedFormatPreviewPdf(cacheKey)
      .then((stored) => {
        if (cancelled || !stored) return;
        rememberIssuedDocFormatPreview(cacheKey, stored);
        setBlob(stored);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [cacheKey, enabled, cacheEpoch]);

  const thumbReady = thumbKey ? Boolean(getCachedPdfThumbnail(thumbKey)) : false;
  const loading = enabled && Boolean(cacheKey) && !blob && !thumbReady && !failed;

  return { blob, cacheKey, loading, failed };
}