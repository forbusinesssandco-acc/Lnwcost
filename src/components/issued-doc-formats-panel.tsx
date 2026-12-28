"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/app-state";
import { CompanyDocNumberRulesModal } from "@/components/company-doc-number-rules";
import { ChevronEnd, LucideGlyph, UiIcons } from "@/components/icons";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { PdfCanvasThumbnail, PdfCanvasViewer } from "@/components/pdf-canvas-document";
import { GlassHint, GlassHintTruncated } from "@/components/glass-hint";
import { FieldInlineError, OverlayCloseIconButton, SectionHead, focusRing, GlassHintIconButton } from "@/components/ui";
import { ISSUED_DOC_KINDS, type IssuedDocKind } from "@/constants/sheets";
import { useIssuedDocPreviewBlob } from "@/hooks/use-issued-doc-preview-blob";
import { saveCompany, type CompanyRecord } from "@/lib/companies/store";
import { activeCompanyAccount } from "@/lib/companies/account-db";
import { buildIssuedDocFormatPreviewBlob } from "@/lib/po/build-issued-doc-format-preview-blob";
import { loadPoFont } from "@/lib/po/pdf";
import { issuedDocKindLabel } from "@/lib/po/issued-doc-labels";
import {
  collectIssuedFormatPreviewRetainRecordIds,
  issuedDocFormatPreviewRevision,
  rememberIssuedDocFormatPreview,
} from "@/lib/po/issued-doc-format-preview";
import {
  purgeIssuedFormatPreviewStore,
  rememberStoredIssuedFormatPreviewPdf,
} from "@/lib/po/issued-doc-format-preview-store";
import {
  hydrateIssuedFormatPreviewThumbsFromLocal,
  issuedFormatPreviewCachesReady,
  warmIssuedFormatPreviewCaches,
} from "@/lib/po/issued-doc-format-preview-warm";
import { issuedDocLayoutList, type IssuedDocLayoutId } from "@/lib/po/issued-doc-layouts";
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

const DEFAULT_PREVIEW_KIND: IssuedDocKind = "po";

const PREVIEW_ZOOM_MIN = 0.5;
const PREVIEW_ZOOM_MAX = 4;
const PREVIEW_ZOOM_STEP = 0.25;

function clampPreviewZoom(value: number): number {
  return Math.min(PREVIEW_ZOOM_MAX, Math.max(PREVIEW_ZOOM_MIN, Math.round(value * 100) / 100));
}

function IssuedDocLayoutThumb({
  company,
  themeId,
  label,
  thumbClass,
  compact,
  previewKind,
  previewCacheEpoch,
}: {
  company: CompanyRecord;
  themeId: IssuedDocLayoutId;
  label: string;
  thumbClass: string;
  compact: boolean;
  previewKind: IssuedDocKind;
  previewCacheEpoch: number;
}) {
  const { cacheKey, failed } = useIssuedDocPreviewBlob(
    company,
    previewKind,
    themeId,
    false,
    previewCacheEpoch,
  );
  const thumbKey = cacheKey ? `${cacheKey}:p1` : "";
  const { accountId } = useApp();

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewBytes, setPreviewBytes] = useState<ArrayBuffer | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewZoom, setPreviewZoom] = useState(1);
  const previewZoomLabelId = useId();

  const previewTitle = `${issuedDocKindLabel(previewKind)}.pdf`;

  const closePreview = useCallback(() => {
    setPreviewOpen(false);
    setPreviewZoom(1);
  }, []);

  const zoomPreviewIn = useCallback(
    () => setPreviewZoom((value) => clampPreviewZoom(value + PREVIEW_ZOOM_STEP)),
    [],
  );
  const zoomPreviewOut = useCallback(
    () => setPreviewZoom((value) => clampPreviewZoom(value - PREVIEW_ZOOM_STEP)),
    [],
  );
  const resetPreviewZoom = useCallback(() => setPreviewZoom(1), []);

  const loadPreviewBytes = useCallback(async (): Promise<ArrayBuffer | null> => {
    if (!accountId || activeCompanyAccount() !== accountId) return null;
    const font = await loadPoFont();
    if (activeCompanyAccount() !== accountId) return null;
    const pdfBlob = await buildIssuedDocFormatPreviewBlob(company, previewKind, themeId, font);
    if (activeCompanyAccount() !== accountId) return null;
    if (cacheKey) {
      rememberIssuedDocFormatPreview(cacheKey, pdfBlob);
      rememberStoredIssuedFormatPreviewPdf(cacheKey, pdfBlob);
    }
    return pdfBlob.arrayBuffer();
  }, [accountId, cacheKey, company, previewKind, themeId]);

  useEffect(() => {
    if (!previewOpen) {
      queueMicrotask(() => {
        setPreviewBytes(null);
        setPreviewLoading(false);
      });
      return;
    }
    let cancelled = false;
    queueMicrotask(() => setPreviewLoading(true));
    void loadPreviewBytes()
      .then((buffer) => {
        if (!cancelled) setPreviewBytes(buffer);
      })
      .catch(() => {
        if (!cancelled) setPreviewBytes(null);
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [previewOpen, previewKind, previewCacheEpoch, loadPreviewBytes]);

  useEffect(() => {
    if (!previewOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "+" || event.key === "=") zoomPreviewIn();
      if (event.key === "-") zoomPreviewOut();
      if (event.key === "0") resetPreviewZoom();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewOpen, resetPreviewZoom, zoomPreviewIn, zoomPreviewOut]);

  const previewDialogTitleId = `issued-doc-format-preview-${themeId}-title`;
  const previewZoomPercent = Math.round(previewZoom * 100);

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="rounded-xl p-0.5">
        <div className={`${thumbClass} w-full overflow-hidden rounded-xl border border-line bg-white`}>
          <GlassHint
            hint={failed ? "โหลดตัวอย่างไม่สำเร็จ" : `เปิดตัวอย่าง ${issuedDocKindLabel(previewKind)}`}
            wrapperClassName="size-full min-h-full"
          >
            <button
              type="button"
              className={`group/thumb spring flex size-full min-h-full flex-col touch-manipulation ${focusRing}`}
              onClick={() => {
                if (failed) return;
                setPreviewOpen(true);
              }}
              disabled={failed}
              aria-label={
                failed ? "โหลดตัวอย่างไม่สำเร็จ" : `เปิดตัวอย่าง ${issuedDocKindLabel(previewKind)}`
              }
            >
            {failed ? (
              <span className="flex size-full items-center justify-center text-muted" role="status">
                <LucideGlyph icon={UiIcons.filePdf} size={22} />
              </span>
            ) : (
              <PdfCanvasThumbnail
                key={thumbKey || `${previewKind}-${themeId}`}
                cacheKey={thumbKey || undefined}
                maxCssWidth={200}
                pageNumber={1}
                persistIssuedFormatPreview
                previewCacheEpoch={previewCacheEpoch}
                className="pointer-events-none !object-contain size-full bg-white object-top"
              />
            )}
          </button>
          </GlassHint>
        </div>
      </div>
      <DismissibleOverlay
        open={previewOpen}
        onDismiss={closePreview}
        zIndexClass="z-[120]"
        contentClassName="max-w-[min(94vw,40rem)] w-full"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={previewDialogTitleId}
          aria-describedby={previewZoomLabelId}
          className="flex h-[min(84dvh,46rem)] w-full min-w-0 flex-col overflow-hidden rounded-2xl border-0 bg-canvas shadow-lg"
        >
          <header className="flex shrink-0 items-center gap-2 border-b border-line/80 px-3 py-2.5 sm:px-4">
            <GlassHintTruncated
              text={previewTitle}
              className="doc-lightbox-header-title block min-w-0 truncate text-sm text-ink"
              wrapperClassName="min-w-0 flex-1"
            >
              <span id={previewDialogTitleId}>{previewTitle}</span>
            </GlassHintTruncated>
            <p id={previewZoomLabelId} className="sr-only">
              ระดับซูม {previewZoomPercent} เปอร์เซ็นต์
            </p>
            <span className="num min-w-[3.25rem] shrink-0 text-center text-xs text-muted" aria-hidden>
              {previewZoomPercent}%
            </span>
            <GlassHintIconButton
              hint="ย่อภาพ"
              ariaLabel="ซูมออก"
              disabled={previewZoom <= PREVIEW_ZOOM_MIN}
              onClick={zoomPreviewOut}
            >
              <LucideGlyph icon={UiIcons.zoomOut} size={20} />
            </GlassHintIconButton>
            <GlassHintIconButton
              hint="ขยายภาพ"
              ariaLabel="ซูมเข้า"
              disabled={previewZoom >= PREVIEW_ZOOM_MAX}
              onClick={zoomPreviewIn}
            >
              <LucideGlyph icon={UiIcons.zoomIn} size={20} />
            </GlassHintIconButton>
            <GlassHintIconButton hint="รีเซ็ตซูม" ariaLabel="รีเซ็ตการซูม" onClick={resetPreviewZoom}>
              <LucideGlyph icon={UiIcons.rotateCcw} size={18} />
            </GlassHintIconButton>
            <OverlayCloseIconButton hint="ปิดหน้าต่าง" onClick={closePreview} />
          </header>
          <div className="relative min-h-0 flex-1">
            {previewLoading ? (
              <div
                className="flex size-full items-center justify-center"
                role="status"
                aria-live="polite"
                aria-label="กำลังโหลดตัวอย่างเอกสาร"
              >
                <LucideGlyph icon={UiIcons.loader} size={36} className="animate-spin text-emerald" aria-hidden />
              </div>
            ) : previewBytes ? (
              <PdfCanvasViewer bytes={previewBytes} zoom={previewZoom} maxCssWidth={560} />
            ) : (
              <p className="p-6 text-center text-sm text-muted">โหลดตัวอย่างไม่สำเร็จ</p>
            )}
          </div>
        </div>
      </DismissibleOverlay>
      <p
        className={`glass-chip flex w-full flex-col items-center justify-center gap-0.5 rounded-xl text-center tone-surface tone-surface--neutral ${
          compact ? "min-h-9 px-2 text-[0.6875rem]" : "min-h-10 px-2 text-xs"
        }`}
      >
        <span className="text-ink">{label}</span>
      </p>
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
  const [rulesPersisting, setRulesPersisting] = useState(false);
  const company = companiesProp ? pickDefaultCompany(companiesProp) : railCompany;

  const rules = useMemo(
    () => withDefaultDocNumberRules(company?.docNumberRules),
    [company?.docNumberRules],
  );

  useEffect(() => {
    if (companiesProp) return;
    let cancelled = false;
    const load = () => {
      if (!app.accountId || activeCompanyAccount() !== app.accountId) return;
      void ensureCompaniesWithSheet(app.spreadsheetId, app.signedIn, { reconcile: false }).then((rows) => {
        if (cancelled || activeCompanyAccount() !== app.accountId) return;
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
  }, [app.accountId, app.signedIn, app.spreadsheetId, companiesProp]);

  const layoutIds = useMemo(() => issuedDocLayoutList().map((theme) => theme.id), []);
  const previewRevision = company ? issuedDocFormatPreviewRevision(company) : "";
  const [settingsPreviewsOpen, setSettingsPreviewsOpen] = useState(false);
  const previewsActive = layout === "rail" || settingsPreviewsOpen;
  const [previewKind, setPreviewKind] = useState<IssuedDocKind>(DEFAULT_PREVIEW_KIND);
  const [previewCacheEpoch, setPreviewCacheEpoch] = useState(0);
  const previewCompanyRef = useRef(company);
  const previewKindRef = useRef(previewKind);

  useLayoutEffect(() => {
    if (!app.accountId || activeCompanyAccount() !== app.accountId) return;
    previewCompanyRef.current = company;
    previewKindRef.current = previewKind;
    const active = previewCompanyRef.current;
    if (!previewsActive || !active?.id) {
      setPreviewCacheEpoch(0);
      return;
    }

    const kind = previewKindRef.current;
    if (hydrateIssuedFormatPreviewThumbsFromLocal(active, kind, layoutIds)) {
      setPreviewCacheEpoch((value) => value + 1);
    }
    if (issuedFormatPreviewCachesReady(active, kind, layoutIds)) return;

    let timerCancelled = false;
    const timer = window.setTimeout(() => {
      if (timerCancelled || activeCompanyAccount() !== app.accountId) return;
      const current = previewCompanyRef.current;
      if (!current?.id) return;
      const warmCompanyId = current.id;
      const warmKind = previewKindRef.current;

      void warmIssuedFormatPreviewCaches(current, warmKind, layoutIds)
        .catch(() => undefined)
        .then((didWork) => {
          if (!didWork || activeCompanyAccount() !== app.accountId) return;
          if (previewCompanyRef.current?.id === warmCompanyId) {
            setPreviewCacheEpoch((value) => value + 1);
          }
        });
    }, 120);

    return () => {
      timerCancelled = true;
      window.clearTimeout(timer);
    };
  }, [app.accountId, company, company?.id, layoutIds, previewRevision, previewKind, previewsActive]);

  useLayoutEffect(() => {
    if (!app.accountId || activeCompanyAccount() !== app.accountId) return;
    const active = previewCompanyRef.current;
    if (!active?.id) return;
    const retainCompanies = companiesProp ?? [active];
    const retainIds = collectIssuedFormatPreviewRetainRecordIds(retainCompanies, ISSUED_DOC_KINDS, layoutIds);
    void purgeIssuedFormatPreviewStore(retainIds).catch(() => undefined);
  }, [app.accountId, companiesProp, company?.id, layoutIds, previewRevision]);

  const thumbClass = layout === "rail"
    ? "aspect-[3/4] min-h-[7.5rem] w-full"
    : "aspect-[3/4] min-h-[11.5rem] w-full";

  async function persistCompany(patch: Partial<CompanyRecord>) {
    if (!company) return;
    const accountId = app.accountId;
    if (!accountId || activeCompanyAccount() !== accountId) return;
    const updated: CompanyRecord = {
      ...company,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await saveCompany(updated, accountId);
    if (activeCompanyAccount() !== accountId) return;
    if (app.signedIn && app.spreadsheetId?.trim()) {
      await pushCompaniesToSheet(app.spreadsheetId, [updated]);
    }
    if (activeCompanyAccount() !== accountId) return;
    if (onCompanyUpdate) onCompanyUpdate(updated);
    else setRailCompany(updated);
    void refreshCompanies?.();
  }

  async function persistRules(nextRules: CompanyDocNumberRules) {
    await persistCompany({ docNumberRules: nextRules });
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

  const formatsBody = previewsActive ? (
    <>
      <button
        type="button"
        className={`glass-chip flex items-center justify-center rounded-xl text-ink touch-manipulation ${focusRing} ${
          rail
            ? "mt-2 min-h-9 w-full px-2 text-[0.6875rem]"
            : "home-bento-action-btn mt-3 inline-flex w-fit min-h-11 px-4 text-sm"
        }`}
        onClick={() => openRules(previewKind)}
      >
        รูปแบบเลขที่เอกสาร
      </button>
      <div className="mt-2 w-full min-w-0">
        <div
          className="lnw-scrollbar-h flex flex-nowrap gap-1.5 pb-0.5"
          role="radiogroup"
          aria-label="ชนิดเอกสารตัวอย่าง"
        >
          {ISSUED_DOC_KINDS.map((kind) => {
            const active = previewKind === kind;
            return (
              <button
                key={kind}
                type="button"
                role="radio"
                aria-checked={active}
                className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-ink touch-manipulation ${focusRing} ${
                  rail ? "text-[0.6875rem]" : "text-xs"
                } ${active ? "bg-[var(--tone-positive-bg)]" : "glass-chip"}`}
                onClick={(event) => {
                  event.preventDefault();
                  if (previewKind === kind) return;
                  setPreviewKind(kind);
                }}
              >
                {issuedDocKindLabel(kind)}
              </button>
            );
          })}
        </div>
      </div>
      <div className={rail ? "mt-2 flex w-full flex-col gap-2" : "mt-2 w-full max-w-[11rem]"} dir="ltr">
        {issuedDocLayoutList().map((theme) => (
          <IssuedDocLayoutThumb
            key={theme.id}
            company={company}
            themeId={theme.id}
            label={theme.label}
            thumbClass={thumbClass}
            compact={rail}
            previewKind={previewKind}
            previewCacheEpoch={previewCacheEpoch}
          />
        ))}
      </div>
      <FieldInlineError align="center">{rulesError}</FieldInlineError>
      {!rail && !company.isDefault ? (
        <p className="mt-2 text-xs text-muted">ใช้โปรไฟล์บริษัทค่าเริ่มต้น — {company.legalName}</p>
      ) : null}
    </>
  ) : null;

  return (
    <>
      <div className={rootClass}>
        {rail ? (
          <>
            <p className="text-center text-xs text-muted">รูปแบบเอกสาร</p>
            {formatsBody}
          </>
        ) : (
          <details
            className="group/fold w-full rounded-2xl"
            onToggle={(event) => setSettingsPreviewsOpen(event.currentTarget.open)}
          >
            <summary
              className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 touch-manipulation ${focusRing} [&::-webkit-details-marker]:hidden`}
            >
              <SectionHead icon={UiIcons.docNumber} title="รูปแบบเอกสาร" />
              <ChevronEnd className="shrink-0 transition-transform group-open/fold:rotate-90" />
            </summary>
            <div className="pt-1">{formatsBody}</div>
          </details>
        )}
      </div>
      <CompanyDocNumberRulesModal
        open={modalOpen}
        initialKind={modalKind}
        rules={rules}
        onDismiss={() => {
          if (rulesPersisting) return;
          setModalOpen(false);
          setRulesError(null);
        }}
        pending={rulesPersisting}
        onValidationError={setRulesError}
        onConfirm={(nextRules) => {
          const message = validateCompanyDocNumberRules(nextRules);
          if (message) {
            setRulesError(message);
            return;
          }
          setRulesPersisting(true);
          void persistRules(nextRules)
            .then(() => {
              setRulesError(null);
              setModalOpen(false);
            })
            .finally(() => setRulesPersisting(false));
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
