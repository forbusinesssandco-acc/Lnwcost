import {
  COOKIE_CONSENT_OPEN_EVENT,
  COOKIE_CONSENT_STORAGE_KEY,
  COOKIE_CONSENT_VERSION,
} from "@/lib/cookie-consent/constants";

export type CookieConsentRecord = {
  version: string;
  /** Always true — required for login and security cookies. */
  necessary: true;
  analytics: boolean;
  marketing: boolean;
  savedAt: string;
};

export function createCookieConsent(analytics: boolean, marketing: boolean): CookieConsentRecord {
  return {
    version: COOKIE_CONSENT_VERSION,
    necessary: true,
    analytics,
    marketing,
    savedAt: new Date().toISOString(),
  };
}

export function necessaryOnlyConsent(): CookieConsentRecord {
  return createCookieConsent(false, false);
}

/** User chose “accept all” optional categories (storage reflects intent even if not wired yet). */
export function fullCookieConsent(): CookieConsentRecord {
  return createCookieConsent(true, true);
}

export function isCookieConsentCurrent(record: CookieConsentRecord | null | undefined): boolean {
  return record?.version === COOKIE_CONSENT_VERSION && record.necessary === true;
}

export function readCookieConsentRaw(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
}

export function parseCookieConsentRaw(raw: string | null): CookieConsentRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as CookieConsentRecord;
    if (parsed.necessary !== true) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function readCookieConsent(): CookieConsentRecord | null {
  return parseCookieConsentRaw(readCookieConsentRaw());
}

export function writeCookieConsent(record: CookieConsentRecord): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(record));
}

export function openCookiePreferences(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(COOKIE_CONSENT_OPEN_EVENT));
}