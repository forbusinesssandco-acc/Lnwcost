import { COOKIE_CONSENT_STORAGE_KEY, COOKIE_CONSENT_VERSION } from "@/lib/cookie-consent/constants";

export type CookieConsentRecord = {
  version: string;
  /** Always true — required for login and security cookies. */
  necessary: true;
  savedAt: string;
};

export function necessaryOnlyConsent(): CookieConsentRecord {
  return {
    version: COOKIE_CONSENT_VERSION,
    necessary: true,
    savedAt: new Date().toISOString(),
  };
}

export function isCookieConsentCurrent(record: CookieConsentRecord | null | undefined): boolean {
  return record?.version === COOKIE_CONSENT_VERSION && record.necessary === true;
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

export function writeCookieConsent(record: CookieConsentRecord): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(record));
}