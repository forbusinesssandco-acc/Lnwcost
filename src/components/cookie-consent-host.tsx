"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { LegalReaderOverlay } from "@/components/legal/legal-reader-overlay";
import { focusRing } from "@/components/ui";
import { COOKIE_CONSENT_STORAGE_KEY } from "@/lib/cookie-consent/constants";
import {
  isCookieConsentCurrent,
  necessaryOnlyConsent,
  parseCookieConsentRaw,
  writeCookieConsent,
  type CookieConsentRecord,
} from "@/lib/cookie-consent/preferences";

function CookieBannerBtn({
  children,
  onClick,
  ariaLabel,
}: {
  children: ReactNode;
  onClick: () => void;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      className={`glass-btn spring flex min-h-9 shrink-0 items-center justify-center rounded-xl px-3 text-xs touch-manipulation glass-btn-quiet glass-btn-confirm ${focusRing}`}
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

export function CookieConsentHost() {
  const clientReady = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const consentRaw = useSyncExternalStore(subscribeCookie, getConsentSnapshot, () => null);
  const stored = useMemo(() => parseCookieConsentRaw(consentRaw), [consentRaw]);
  const bannerVisible = clientReady && !isCookieConsentCurrent(stored);
  const [bannerMounted, setBannerMounted] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const privacyLinkClass = `text-ink underline decoration-[var(--line)] underline-offset-[3px] hover:decoration-ink ${focusRing} rounded-sm`;

  useEffect(() => {
    if (bannerVisible) {
      queueMicrotask(() => setBannerMounted(true));
      return;
    }
    const hide = window.setTimeout(() => setBannerMounted(false), 280);
    return () => window.clearTimeout(hide);
  }, [bannerVisible]);

  const accept = useCallback(() => {
    const record: CookieConsentRecord = necessaryOnlyConsent();
    writeCookieConsent(record);
    emitCookie();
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
          className="cookie-consent-banner pointer-events-none fixed inset-0 z-[108] flex items-center justify-center p-4"
          data-open={bannerVisible ? "true" : "false"}
          inert={!bannerVisible || privacyOpen ? true : undefined}
          role="dialog"
          aria-label="คุกกี้ที่จำเป็น"
          aria-modal="true"
        >
          <div className="pointer-events-auto flex w-fit max-w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-3 rounded-2xl glass px-4 py-3.5">
            <p className="text-pretty text-center text-xs leading-relaxed text-muted">
              <span className="text-ink">คุกกี้</span> — ใช้เฉพาะที่จำเป็นต่อล็อกอิน ไม่มีโฆษณาหรือติดตามข้ามเว็บ{" "}
              <button type="button" className={privacyLinkClass} onClick={() => setPrivacyOpen(true)}>
                นโยบายความเป็นส่วนตัว
              </button>
            </p>
            <div className="flex justify-center">
              <CookieBannerBtn ariaLabel="ยอมรับคุกกี้ที่จำเป็น" onClick={accept}>
                ยอมรับ
              </CookieBannerBtn>
            </div>
          </div>
        </div>
      ) : null}
      <LegalReaderOverlay open={privacyOpen} kind="privacy" onClose={() => setPrivacyOpen(false)} />
    </>
  );
}