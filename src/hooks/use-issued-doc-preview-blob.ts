"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { IssuedDocKind } from "@/constants/sheets";
import type { CompanyRecord } from "@/lib/companies/store";
import { formatDocNumberFromRule, withDefaultDocNumberRules } from "@/lib/po/doc-number-rules";
import { buildBlankIssuedDocPreviewPdf } from "@/lib/po/blank-preview-pdf";
import {
  ISSUED_DOC_FORMAT_PREVIEW_DATE,
  issuedDocFormatPreviewCacheKey,
  issuedDocFormatPreviewRevision,
  readCachedIssuedDocFormatPreview,
  rememberIssuedDocFormatPreview,
} from "@/lib/po/issued-doc-format-preview";
import type { IssuedDocLayoutId } from "@/lib/po/issued-doc-layouts";
import { normalizeIssuedDocLayoutId } from "@/lib/po/issued-doc-layouts";
import { loadPoFont } from "@/lib/po/pdf";

export function useIssuedDocPreviewBlob(
  company: CompanyRecord | null,
  kind: IssuedDocKind,
  layoutId: IssuedDocLayoutId,
  enabled = true,
): { blob: Blob | null; cacheKey: string; loading: boolean; failed: boolean } {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const companyRef = useRef(company);
  companyRef.current = company;

  const companyId = company?.id ?? "";
  const companyRevision = company ? issuedDocFormatPreviewRevision(company) : "";

  const cacheKey = useMemo(() => {
    if (!companyId) return "";
    return issuedDocFormatPreviewCacheKey(companyId, kind, companyRevision, layoutId);
  }, [companyId, companyRevision, kind, layoutId]);

  useEffect(() => {
    const activeCompany = companyRef.current;
    if (!enabled || !activeCompany || !cacheKey) {
      setBlob(null);
      setLoading(false);
      setFailed(false);
      return;
    }
    const cached = readCachedIssuedDocFormatPreview(cacheKey);
    if (cached) {
      setBlob(cached);
      setLoading(false);
      setFailed(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    void (async () => {
      try {
        const font = await loadPoFont();
        const logo = activeCompany.logo
          ? new Uint8Array(await activeCompany.logo.arrayBuffer())
          : null;
        const rules = withDefaultDocNumberRules(activeCompany.docNumberRules);
        const sampleNumber = formatDocNumberFromRule(rules[kind], ISSUED_DOC_FORMAT_PREVIEW_DATE, 1) || "";
        const bytes = await buildBlankIssuedDocPreviewPdf(
          activeCompany,
          kind,
          sampleNumber,
          ISSUED_DOC_FORMAT_PREVIEW_DATE,
          font,
          logo,
          normalizeIssuedDocLayoutId(layoutId),
        );
        if (cancelled) return;
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        const next = new Blob([copy], { type: "application/pdf" });
        rememberIssuedDocFormatPreview(cacheKey, next);
        setBlob(next);
        setLoading(false);
      } catch {
        if (!cancelled) {
          setFailed(true);
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [cacheKey, enabled, kind, layoutId]);

  return { blob, cacheKey, loading, failed };
}