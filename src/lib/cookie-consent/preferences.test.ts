import { describe, expect, it } from "vitest";
import { COOKIE_CONSENT_VERSION } from "@/lib/cookie-consent/constants";
import {
  createCookieConsent,
  fullCookieConsent,
  isCookieConsentCurrent,
  necessaryOnlyConsent,
} from "@/lib/cookie-consent/preferences";

describe("cookie consent preferences", () => {
  it("marks current version as valid", () => {
    expect(isCookieConsentCurrent(necessaryOnlyConsent())).toBe(true);
    expect(isCookieConsentCurrent(createCookieConsent(false, false))).toBe(true);
    expect(isCookieConsentCurrent({ ...necessaryOnlyConsent(), version: "0" })).toBe(false);
    expect(isCookieConsentCurrent(null)).toBe(false);
  });

  it("stores version on create", () => {
    expect(necessaryOnlyConsent().version).toBe(COOKIE_CONSENT_VERSION);
  });

  it("distinguishes accept-all from necessary-only", () => {
    expect(fullCookieConsent().analytics).toBe(true);
    expect(fullCookieConsent().marketing).toBe(true);
    expect(necessaryOnlyConsent().analytics).toBe(false);
    expect(necessaryOnlyConsent().marketing).toBe(false);
  });
});