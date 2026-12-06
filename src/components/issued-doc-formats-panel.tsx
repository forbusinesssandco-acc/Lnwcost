"use client";

import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/app-state";
import { CompanyDocNumberRulesModal } from "@/components/company-doc-number-rules";
import { ImportQuoteDocumentPreview } from "@/components/import-quote-document-preview";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { SectionHead, focusRing } from "@/components/ui";
import type { IssuedDocKind } from "@/constants/sheets";
import { useIssuedDocPreviewBlob } from "@/hooks/use-issued-doc-preview-blob";
import { saveCompany, type CompanyRecord } from "@/lib/companies/store";
import { issuedDocKindLabel } from "@/lib/po/issued-doc-labels";
import { issuedDocFormatPreviewRevision } from "@/lib/po/issued-doc-format-preview";
import {
  validateCompanyDocNumberRules,
  withDefaultDocNumberRules,
  type CompanyDocNumberRules,
} from "@/lib/po/doc-number-rules";
import { ensureCompaniesWithSheet } from "@/lib/sheets/pull-companies";
import { pushCompaniesToSheet } from "@/lib/sheets/push-companies";

function pickDefaultCompany(rows: CompanyRecord[]): CompanyRecord | null {
  if (rows.length === 0) return null;
  return rows.find((row) => row.isDefault) ?? rows[0] ?? null;
}

/** ตัวอย่าง PDF ใช้เลย์เอาต์เดียวกันทุกชนิด — แสดงใบสั่งซื้อเป็นตัวแทน */
const ISSUED_DOC_FORMAT_PREVIEW_KIND: IssuedDocKind = "po";

export function IssuedDocFormatsPanel({ layout }: { layout: "rail" | "settings" }) {
  const app = useApp();
  const [company, setCompany] = useState<CompanyRecord | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalKind, setModalKind] = useState<IssuedDocKind>("po");
  const [rulesError, setRulesError] = useState<string | null>(null);

  const rules = useMemo(
    () => withDefaultDocNumberRules(company?.docNumberRules),
    [company?.docNumberRules],
  );

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      void ensureCompaniesWithSheet(app.spreadsheetId, {
        reconcile: Boolean(app.signedIn && app.spreadsheetId?.trim()),
      }).then((rows) => {
        if (cancelled) return;
        const next = pickDefaultCompany(rows);
        setCompany((prev) => {
          if (!next) return null;
          if (prev && prev.id === next.id && issuedDocFormatPreviewRevision(prev) === issuedDocFormatPreviewRevision(next)) {
            return prev;
          }
          return next;
        });
      });
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", load);
    };
  }, [app.signedIn, app.spreadsheetId]);

  const { blob, cacheKey, loading, failed } = useIssuedDocPreviewBlob(
    company,
    ISSUED_DOC_FORMAT_PREVIEW_KIND,
  );

  const previewFileName = `${issuedDocKindLabel(ISSUED_DOC_FORMAT_PREVIEW_KIND)}.pdf`;
  const thumbClass = layout === "rail"
    ? "aspect-[3/4] min-h-[7.5rem] w-full"
    : "aspect-[3/4] min-h-[11.5rem] w-full";

  async function persistRules(nextRules: CompanyDocNumberRules) {
    if (!company) return;
    const updated: CompanyRecord = {
      ...company,
      docNumberRules: nextRules,
      updatedAt: new Date().toISOString(),
    };
    await saveCompany(updated);
    if (app.signedIn && app.spreadsheetId?.trim()) {
      await pushCompaniesToSheet(app.spreadsheetId, [updated]);
    }
    setCompany(updated);
  }

  function openRules(kind: IssuedDocKind) {
    setModalKind(kind);
    setRulesError(null);
    setModalOpen(true);
  }

  const rail = layout === "rail";
  const rootClass = rail
    ? "shell-rail-doc-formats shrink-0 border-t border-[var(--line)]/55 pt-2 pb-1"
    : "issued-doc-formats issued-doc-formats--settings";

  if (!company) {
    return <EmptyIssuedDocFormats layout={layout} />;
  }

  return (
    <>
      <div className={rootClass}>
        {rail ? (
          <p className="text-center text-xs text-muted">รูปแบบเอกสาร</p>
        ) : (
          <SectionHead
            icon={UiIcons.docNumber}
            title="รูปแบบเอกสาร"
            hint="ตัวอย่างหน้าเอกสารที่ออก ไว้ดูรูปแบบที่กำลังใช้อยู่"
          />
        )}
        <div
          className={`${rail ? "mt-2" : "mt-3"} flex w-full shrink-0 flex-col overflow-visible ${
            rail ? "items-center" : "max-w-[10.25rem]"
          }`}
          dir="ltr"
        >
          {blob || loading ? (
            <ImportQuoteDocumentPreview
              blob={blob ?? undefined}
              mimeType="application/pdf"
              fileName={previewFileName}
              cacheKey={cacheKey}
              className={thumbClass}
            />
          ) : (
            <div className={`relative z-0 shrink-0 ${thumbClass}`}>
              <div
                className="absolute inset-0 flex flex-col overflow-hidden rounded-xl border border-line bg-white"
                role="status"
                aria-live="polite"
                aria-label={
                  failed ? "สร้างตัวอย่างเอกสารไม่ได้" : "กำลังโหลดตัวอย่างเอกสาร"
                }
              >
                {failed ? (
                  <span className="flex size-full flex-col items-center justify-center gap-2 px-2 text-center text-xs text-muted">
                    <LucideGlyph icon={UiIcons.filePdf} size={28} />
                    <span className="line-clamp-2">{previewFileName}</span>
                  </span>
                ) : (
                  <span className="flex size-full items-center justify-center">
                    <LucideGlyph
                      icon={UiIcons.loader}
                      size={28}
                      className={`animate-spin text-emerald ${loading ? "" : "opacity-40"}`}
                      aria-hidden
                    />
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
        <button
          type="button"
          className={`glass-chip flex w-full items-center justify-center rounded-xl text-ink touch-manipulation ${focusRing} ${
            rail ? "mt-1.5 min-h-9 px-2 text-[0.6875rem]" : "home-bento-action-btn mt-3 min-h-11 max-w-[14rem] text-sm"
          }`}
          onClick={() => openRules(ISSUED_DOC_FORMAT_PREVIEW_KIND)}
        >
          ตั้งรูปแบบ
        </button>
        {rulesError ? (
          <p className="mt-1 text-center text-[0.625rem] text-[var(--color-destructive)]">{rulesError}</p>
        ) : null}
        {!rail && !company.isDefault ? (
          <p className="mt-2 text-xs text-muted">ใช้โปรไฟล์บริษัทค่าเริ่มต้น — {company.legalName}</p>
        ) : null}
      </div>
      <CompanyDocNumberRulesModal
        open={modalOpen}
        initialKind={modalKind}
        rules={rules}
        onDismiss={() => {
          setModalOpen(false);
          setRulesError(null);
        }}
        onValidationError={setRulesError}
        onConfirm={(nextRules) => {
          const message = validateCompanyDocNumberRules(nextRules);
          if (message) {
            setRulesError(message);
            return;
          }
          void persistRules(nextRules);
          setRulesError(null);
        }}
      />
    </>
  );
}

function EmptyIssuedDocFormats({ layout }: { layout: "rail" | "settings" }) {
  const rail = layout === "rail";
  if (rail) {
    return (
      <div className="shell-rail-doc-formats shrink-0 border-t border-[var(--line)]/55 pt-2 pb-1">
        <p className="text-center text-xs text-muted">รูปแบบเอกสาร</p>
        <p className="mt-1.5 text-center text-[0.6875rem] text-muted">เพิ่มบริษัทในตั้งค่าก่อน</p>
      </div>
    );
  }
  return (
    <div className="issued-doc-formats issued-doc-formats--settings">
      <SectionHead
        icon={UiIcons.docNumber}
        title="รูปแบบเอกสาร"
        hint="ตัวอย่างหน้าเอกสารที่ออก ไว้ดูรูปแบบที่กำลังใช้อยู่"
      />
      <p className="mt-2 text-sm text-muted">เพิ่มบริษัทด้านบนก่อนตั้งรูปแบบเอกสาร</p>
    </div>
  );
}