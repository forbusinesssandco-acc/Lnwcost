import { describe, expect, it } from "vitest";
import { COOKIE_CONSENT_VERSION } from "@/lib/cookie-consent/constants";
import { isCookieConsentCurrent, necessaryOnlyConsent } from "@/lib/cookie-consent/preferences";

describe("cookie consent preferences", () => {
  it("marks current version as valid", () => {
    expect(isCookieConsentCurrent(necessaryOnlyConsent())).toBe(true);
    expect(isCookieConsentCurrent({ ...necessaryOnlyConsent(), version: "0" })).toBe(false);
    expect(isCookieConsentCurrent(null)).toBe(false);
  });

  it("stores version on create", () => {
    expect(necessaryOnlyConsent().version).toBe(COOKIE_CONSENT_VERSION);
  });
});