"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/app-state";
import { CompanyDocNumberRulesModal } from "@/components/company-doc-number-rules";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { SectionHead, focusRing } from "@/components/ui";
import type { IssuedDocKind } from "@/constants/sheets";
import { useFormatPreviewThumbShot } from "@/hooks/use-format-preview-thumb-shot";
import { useIssuedDocPreviewBlob } from "@/hooks/use-issued-doc-preview-blob";
import { saveCompany, type CompanyRecord } from "@/lib/companies/store";
import { issuedDocKindLabel } from "@/lib/po/issued-doc-labels";
import { issuedDocFormatPreviewRevision } from "@/lib/po/issued-doc-format-preview";
import {
  hydrateIssuedFormatPreviewThumbsFromLocal,
  warmIssuedFormatPreviewCaches,
} from "@/lib/po/issued-doc-format-preview-warm";
import {
  issuedDocLayoutList,
  normalizeIssuedDocLayoutId,
  type IssuedDocLayoutId,
} from "@/lib/po/issued-doc-layouts";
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

function IssuedDocLayoutThumb({
  company,
  themeId,
  label,
  selected,
  onSelect,
  thumbClass,
  previewFileName,
  compact,
  previewCacheEpoch,
}: {
  company: CompanyRecord;
  themeId: IssuedDocLayoutId;
  label: string;
  selected: boolean;
  onSelect: () => void;
  thumbClass: string;
  previewFileName: string;
  compact: boolean;
  previewCacheEpoch: number;
}) {
  const { blob, cacheKey, failed } = useIssuedDocPreviewBlob(
    company,
    ISSUED_DOC_FORMAT_PREVIEW_KIND,
    themeId,
    true,
    previewCacheEpoch,
  );
  const shot = useFormatPreviewThumbShot(
    company,
    ISSUED_DOC_FORMAT_PREVIEW_KIND,
    themeId,
    cacheKey,
    previewCacheEpoch,
  );
  const showSpinner = !shot && !failed && Boolean(cacheKey);

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div
        className={`rounded-xl p-0.5 ${selected ? "ring-2 ring-[var(--emerald)] ring-offset-2 ring-offset-transparent" : ""}`}
      >
        <div className={`${thumbClass} w-full overflow-hidden rounded-xl border border-line bg-white`}>
          <button
            type="button"
            className={`group/thumb spring flex size-full min-h-full flex-col touch-manipulation ${focusRing}`}
            onClick={() => {
              if (!blob) return;
              const url = URL.createObjectURL(blob);
              window.open(url, "_blank", "noopener,noreferrer");
              window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
            }}
            disabled={!shot}
            aria-label={shot ? `เปิดตัวอย่าง ${previewFileName}` : "ตัวอย่างเอกสาร"}
          >
            {shot ? (
              // eslint-disable-next-line @next/next/no-img-element -- cached format preview jpeg
              <img src={shot.url} alt="" className="size-full object-cover object-top" />
            ) : showSpinner ? (
              <span
                className="flex size-full items-center justify-center"
                role="status"
                aria-live="polite"
                aria-label="กำลังโหลดตัวอย่างเอกสาร"
              >
                <LucideGlyph icon={UiIcons.loader} size={22} className="animate-spin text-emerald" aria-hidden />
              </span>
            ) : failed ? (
              <span className="flex size-full items-center justify-center text-muted" role="status">
                <LucideGlyph icon={UiIcons.filePdf} size={22} />
              </span>
            ) : (
              <span className="flex size-full items-center justify-center" aria-hidden />
            )}
          </button>
        </div>
      </div>
      <button
        type="button"
        aria-pressed={selected}
        className={`glass-chip flex w-full flex-col items-center justify-center gap-0.5 rounded-xl text-center touch-manipulation ${focusRing} ${
          selected ? "tone-surface tone-surface--positive" : "tone-surface tone-surface--neutral"
        } ${compact ? "min-h-9 px-2 text-[0.6875rem]" : "min-h-10 px-2 text-xs"}`}
        onClick={onSelect}
      >
        <span className="text-ink">{label}</span>
        {selected ? <span className="text-[0.625rem] leading-snug text-muted">ใช้งานอยู่</span> : null}
      </button>
    </div>
  );
}

export function IssuedDocFormatsPanel({
  layout,
  companies: companiesProp,
  onCompanyUpdate,
  refreshCompanies,
}: {
  layout: "rail" | "settings";
  companies?: CompanyRecord[];
  onCompanyUpdate?: (record: CompanyRecord) => void;
  refreshCompanies?: () => Promise<CompanyRecord[] | void>;
}) {
  const app = useApp();
  const [railCompany, setRailCompany] = useState<CompanyRecord | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalKind, setModalKind] = useState<IssuedDocKind>("po");
  const [rulesError, setRulesError] = useState<string | null>(null);
  const company = companiesProp ? pickDefaultCompany(companiesProp) : railCompany;

  const rules = useMemo(
    () => withDefaultDocNumberRules(company?.docNumberRules),
    [company?.docNumberRules],
  );

  useEffect(() => {
    if (companiesProp) return;
    let cancelled = false;
    const load = () => {
      void ensureCompaniesWithSheet(app.spreadsheetId, app.signedIn, { reconcile: false }).then((rows) => {
        if (cancelled) return;
        const next = pickDefaultCompany(rows);
        setRailCompany((prev) => {
          if (!next) return null;
          if (prev && prev.id === next.id && issuedDocFormatPreviewRevision(prev) === issuedDocFormatPreviewRevision(next)) {
            return prev;
          }
          return next;
        });
      });
    };
    load();
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
    };
  }, [app.signedIn, app.spreadsheetId, companiesProp]);

  const layoutId = normalizeIssuedDocLayoutId(company?.issuedDocLayout);
  const previewRevision = company ? issuedDocFormatPreviewRevision(company) : "";
  const [previewCacheEpoch, setPreviewCacheEpoch] = useState(0);
  const previewCompanyRef = useRef(company);

  useLayoutEffect(() => {
    previewCompanyRef.current = company;
    const active = previewCompanyRef.current;
    if (!active?.id) {
      setPreviewCacheEpoch(0);
      return;
    }

    const layoutIds = issuedDocLayoutList().map((theme) => theme.id);
    let timerCancelled = false;

    const timer = window.setTimeout(() => {
      if (timerCancelled) return;
      const current = previewCompanyRef.current;
      if (!current?.id) return;
      const warmCompanyId = current.id;

      if (hydrateIssuedFormatPreviewThumbsFromLocal(current, ISSUED_DOC_FORMAT_PREVIEW_KIND, layoutIds)) {
        setPreviewCacheEpoch((value) => value + 1);
      }

      void warmIssuedFormatPreviewCaches(current, ISSUED_DOC_FORMAT_PREVIEW_KIND, layoutIds)
        .catch(() => undefined)
        .finally(() => {
          if (previewCompanyRef.current?.id === warmCompanyId) {
            setPreviewCacheEpoch((value) => value + 1);
          }
        });
    }, 300);

    return () => {
      timerCancelled = true;
      window.clearTimeout(timer);
    };
  }, [company, company?.id, previewRevision]);

  const previewFileName = `${issuedDocKindLabel(ISSUED_DOC_FORMAT_PREVIEW_KIND)}.pdf`;
  const thumbClass = layout === "rail"
    ? "aspect-[3/4] min-h-[7.5rem] w-full"
    : "aspect-[3/4] min-h-[11.5rem] w-full";

  async function persistCompany(patch: Partial<CompanyRecord>) {
    if (!company) return;
    const updated: CompanyRecord = {
      ...company,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await saveCompany(updated);
    if (app.signedIn && app.spreadsheetId?.trim()) {
      await pushCompaniesToSheet(app.spreadsheetId, [updated]);
    }
    if (onCompanyUpdate) onCompanyUpdate(updated);
    else setRailCompany(updated);
    void refreshCompanies?.();
  }

  async function persistRules(nextRules: CompanyDocNumberRules) {
    await persistCompany({ docNumberRules: nextRules });
  }

  async function persistLayout(nextId: IssuedDocLayoutId) {
    if (normalizeIssuedDocLayoutId(company?.issuedDocLayout) === nextId) return;
    await persistCompany({ issuedDocLayout: nextId });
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
            hint="แตะตัวอย่างเพื่อขยายดู กดชื่อแบบเพื่อใช้งาน"
          />
        )}
        <button
          type="button"
          className={`glass-chip flex w-full items-center justify-center rounded-xl text-ink touch-manipulation ${focusRing} ${
            rail
              ? "mt-2 min-h-9 px-2 text-[0.6875rem]"
              : "home-bento-action-btn mt-3 min-h-11 max-w-[21.5rem] text-sm"
          }`}
          onClick={() => openRules(ISSUED_DOC_FORMAT_PREVIEW_KIND)}
        >
          รูปแบบเลขที่เอกสาร
        </button>
        <fieldset
          className={
            rail
              ? "mt-2 flex w-full flex-col gap-2"
              : "mt-2 grid w-full max-w-[21.5rem] grid-cols-2 gap-2"
          }
          dir="ltr"
        >
          <legend className="sr-only">เลือกรูปแบบหน้าเอกสาร</legend>
          {issuedDocLayoutList().map((theme) => (
            <IssuedDocLayoutThumb
              key={theme.id}
              company={company}
              themeId={theme.id}
              label={theme.label}
              selected={layoutId === theme.id}
              onSelect={() => void persistLayout(theme.id)}
              thumbClass={thumbClass}
              previewFileName={previewFileName}
              compact={rail}
              previewCacheEpoch={previewCacheEpoch}
            />
          ))}
        </fieldset>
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
          void persistRules(nextRules).then(() => setRulesError(null));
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