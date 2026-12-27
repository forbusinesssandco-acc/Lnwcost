"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { AppDialogShell } from "@/components/app-dialog-shell";
import { DismissibleOverlay, lnwOverlayPanelDefault } from "@/components/dismissible-overlay";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { Button, focusRing } from "@/components/ui";
import { COOKIE_CONSENT_OPEN_EVENT, COOKIE_CONSENT_STORAGE_KEY } from "@/lib/cookie-consent/constants";
import {
  createCookieConsent,
  fullCookieConsent,
  isCookieConsentCurrent,
  necessaryOnlyConsent,
  parseCookieConsentRaw,
  writeCookieConsent,
  type CookieConsentRecord,
} from "@/lib/cookie-consent/preferences";

function CookieBannerBtn({
  children,
  emphasis,
  onClick,
  ariaLabel,
}: {
  children: ReactNode;
  emphasis?: boolean;
  onClick: () => void;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      className={`glass-btn spring flex min-h-9 shrink-0 items-center justify-center rounded-xl px-3 text-xs touch-manipulation ${
        emphasis ? "glass-btn-emphasis" : "glass-btn-quiet"
      } ${focusRing}`}
      onClick={onClick}
    >
      <span className="glass-btn-label whitespace-nowrap">{children}</span>
    </button>
  );
}

type Listener = () => void;
const listeners = new Set<Listener>();

function subscribeCookie(listener: Listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emitCookie() {
  listeners.forEach((listener) => listener());
}

function getConsentSnapshot(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
}

function CookieCategoryRow({
  title,
  description,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange?: (next: boolean) => void;
}) {
  const id = useId();
  return (
    <p className="flex items-start gap-3 rounded-2xl border border-[var(--line)]/55 px-3 py-3 text-start">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange?.(event.target.checked)}
        className="mt-1 size-4 shrink-0 rounded border-[var(--line)] disabled:opacity-50"
      />
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer text-sm leading-relaxed">
        <span className="block text-ink">{title}</span>
        <span className="mt-1 block text-muted">{description}</span>
      </label>
    </p>
  );
}

function CookiePreferencesDialog({
  open,
  initial,
  onDismiss,
  onSave,
}: {
  open: boolean;
  initial: CookieConsentRecord | null;
  onDismiss: () => void;
  onSave: (record: CookieConsentRecord) => void;
}) {
  const titleId = useId();
  const [analytics, setAnalytics] = useState(() => initial?.analytics ?? false);
  const [marketing, setMarketing] = useState(() => initial?.marketing ?? false);

  return (
    <DismissibleOverlay
      open={open}
      onDismiss={onDismiss}
      zIndexClass="z-[109]"
      contentClassName={lnwOverlayPanelDefault}
    >
      <AppDialogShell
        titleId={titleId}
        title="การตั้งค่าคุกกี้"
        icon={<LucideGlyph icon={UiIcons.cookie} size={20} className="text-ink" />}
        description={
          <p className="text-pretty text-sm leading-relaxed text-muted">
            เลือกหมวดที่อนุญาต คุกกี้จำเป็นเปิดเสมอเพื่อล็อกอินและความปลอดภัย
          </p>
        }
        descriptionClassName="max-w-[28rem] text-pretty text-sm leading-relaxed text-muted"
        actions={
          <div className="flex w-full min-w-0 flex-col gap-3">
            <CookieCategoryRow
              title="จำเป็น"
              description="เซสชัน การเข้าสู่ระบบ Google และบันทึกการยอมรับข้อกำหนด — ปิดไม่ได้"
              checked
              disabled
            />
            <CookieCategoryRow
              title="การวิเคราะห์"
              description="วัดการใช้งานเพื่อปรับปรุงแอป — ขณะนี้แอปยังไม่ใช้คุกกี้หมวดนี้"
              checked={analytics}
              disabled
              onChange={setAnalytics}
            />
            <CookieCategoryRow
              title="การตลาด"
              description="โฆษณาและติดตามข้ามเว็บ — ขณะนี้แอปยังไม่ใช้คุกกี้หมวดนี้"
              checked={marketing}
              disabled
              onChange={setMarketing}
            />
            <Button type="button" variant="confirm" onClick={() => onSave(createCookieConsent(analytics, marketing))}>
              บันทึกการตั้งค่า
            </Button>
            <Button type="button" variant="cancel" onClick={onDismiss}>
              ยกเลิก
            </Button>
          </div>
        }
      />
    </DismissibleOverlay>
  );
}

export function CookieConsentHost() {
  const clientReady = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const consentRaw = useSyncExternalStore(subscribeCookie, getConsentSnapshot, () => null);
  const stored = useMemo(() => parseCookieConsentRaw(consentRaw), [consentRaw]);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const bannerVisible = clientReady && !isCookieConsentCurrent(stored);
  const [bannerMounted, setBannerMounted] = useState(false);

  useEffect(() => {
    if (bannerVisible) {
      queueMicrotask(() => setBannerMounted(true));
      return;
    }
    const hide = window.setTimeout(() => setBannerMounted(false), 280);
    return () => window.clearTimeout(hide);
  }, [bannerVisible]);

  const persist = useCallback((record: CookieConsentRecord) => {
    writeCookieConsent(record);
    emitCookie();
    setPrefsOpen(false);
  }, []);

  useEffect(() => {
    const onOpen = () => setPrefsOpen(true);
    window.addEventListener(COOKIE_CONSENT_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(COOKIE_CONSENT_OPEN_EVENT, onOpen);
  }, []);

  return (
    <>
      {bannerMounted ? (
        <div
          className="cookie-consent-backdrop pointer-events-none fixed inset-0 z-[107]"
          data-open={bannerVisible ? "true" : "false"}
          aria-hidden="true"
        />
      ) : null}
      {bannerMounted ? (
        <div
          className="cookie-consent-banner pointer-events-none fixed inset-x-3 z-[108] max-md:bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:inset-x-auto md:bottom-4 md:left-[var(--shell-content-pl)] md:right-[var(--content-margin-end)] md:px-4"
          data-open={bannerVisible ? "true" : "false"}
          inert={!bannerVisible ? true : undefined}
          role="dialog"
          aria-label="การตั้งค่าคุกกี้"
        >
          <div className="pointer-events-auto mx-auto flex w-full max-w-6xl flex-col gap-2 rounded-2xl glass px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3 sm:px-3.5">
            <p className="min-w-0 flex-1 text-pretty text-xs leading-snug text-muted">
              <span className="text-ink">คุกกี้</span> — ใช้เฉพาะที่จำเป็นต่อล็อกอิน ไม่มีโฆษณาหรือติดตามข้ามเว็บ{" "}
              <Link href="/privacy" className={`text-ink underline underline-offset-2 ${focusRing} rounded-sm`}>
                นโยบายความเป็นส่วนตัว
              </Link>
            </p>
            <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
              <CookieBannerBtn emphasis ariaLabel="ยอมรับคุกกี้ทั้งหมด" onClick={() => persist(fullCookieConsent())}>
                ยอมรับ
              </CookieBannerBtn>
              <CookieBannerBtn ariaLabel="ปฏิเสธคุกกี้ที่ไม่จำเป็น" onClick={() => persist(necessaryOnlyConsent())}>
                ปฏิเสธ<span className="max-sm:hidden">ที่ไม่จำเป็น</span>
              </CookieBannerBtn>
              <CookieBannerBtn ariaLabel="ปรับแต่งคุกกี้" onClick={() => setPrefsOpen(true)}>
                ปรับแต่ง
              </CookieBannerBtn>
            </div>
          </div>
        </div>
      ) : null}
      <CookiePreferencesDialog
        key={prefsOpen ? (consentRaw ?? "none") : "closed"}
        open={prefsOpen}
        initial={stored}
        onDismiss={() => setPrefsOpen(false)}
        onSave={persist}
      />
    </>
  );
}
