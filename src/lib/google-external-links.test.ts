import { describe, expect, it } from "vitest";
import {
  GOOGLE_DRIVE_HOME,
  GOOGLE_SHEETS_HOME,
  googleExternalAccountOpenUrl,
  googleUrlForSignedInAccount,
  preferredLnwcostDriveUrl,
  safeGoogleHref,
} from "@/lib/google-external-links";

describe("googleUrlForSignedInAccount", () => {
  it("adds authuser for drive home", () => {
    expect(googleUrlForSignedInAccount(GOOGLE_DRIVE_HOME, "user@example.com")).toBe(
      "https://drive.google.com/drive/my-drive?authuser=user%40example.com",
    );
  });

  it("merges authuser with existing query", () => {
    expect(
      googleUrlForSignedInAccount("https://drive.google.com/drive/folders/abc?id=1", "a@b.co"),
    ).toContain("authuser=a%40b.co");
  });

  it("leaves url when email empty", () => {
    expect(googleUrlForSignedInAccount(GOOGLE_DRIVE_HOME, "")).toBe(GOOGLE_DRIVE_HOME);
  });
});

describe("googleExternalAccountOpenUrl", () => {
  it("scopes Google Sheets home to session email", () => {
    const cont = new URL(googleExternalAccountOpenUrl(GOOGLE_SHEETS_HOME, "user@example.com")).searchParams.get(
      "continue",
    );
    expect(cont).toContain("docs.google.com/spreadsheets");
    expect(new URL(cont!).searchParams.get("authuser")).toBe("user@example.com");
  });

  it("uses AccountChooser with email and scoped continue", () => {
    const url = googleExternalAccountOpenUrl(GOOGLE_DRIVE_HOME, "user@example.com");
    const parsed = new URL(url);
    expect(parsed.hostname).toBe("accounts.google.com");
    expect(parsed.pathname).toBe("/AccountChooser");
    expect(parsed.searchParams.get("Email")).toBe("user@example.com");
    const cont = parsed.searchParams.get("continue");
    expect(cont).toBeTruthy();
    expect(new URL(cont!).searchParams.get("authuser")).toBe("user@example.com");
  });
});

describe("safeGoogleHref", () => {
  it("keeps https Drive links and drops javascript", () => {
    expect(safeGoogleHref("https://drive.google.com/file/d/abc/view")).toBe(
      "https://drive.google.com/file/d/abc/view",
    );
    expect(safeGoogleHref("javascript:alert(1)")).toBeUndefined();
    expect(safeGoogleHref("https://evil.example/file/d/abc/view")).toBeUndefined();
  });
});

describe("preferredLnwcostDriveUrl", () => {
  it("scopes folder link to session email", () => {
    const url = preferredLnwcostDriveUrl([{ id: "fld", name: "Lnwcost" }], "user@example.com");
    const cont = new URL(url).searchParams.get("continue");
    expect(cont).toContain("/drive/folders/fld");
    expect(new URL(cont!).searchParams.get("authuser")).toBe("user@example.com");
  });
});