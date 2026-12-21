"use client";

import { useApp } from "@/components/app-state";

/** Primary spreadsheet binding for the signed-in Google account. */
export function useGoogleSheets() {
  const app = useApp();
  return {
    ready: app.ready,
    configured: app.configured,
    signedIn: app.signedIn,
    spreadsheetId: app.spreadsheetId,
    setSpreadsheetId: app.setSpreadsheetId,
    email: app.email,
    accountId: app.accountId,
  };
}