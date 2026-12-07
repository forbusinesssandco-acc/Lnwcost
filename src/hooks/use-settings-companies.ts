"use client";

import { useCallback, useEffect, useState } from "react";
import type { CompanyRecord } from "@/lib/companies/store";
import { ensureCompaniesWithSheet, loadSettingsCompanies } from "@/lib/sheets/pull-companies";

export function useSettingsCompanies(spreadsheetId: string, signedIn: boolean) {
  const [companies, setCompanies] = useState<CompanyRecord[]>([]);

  useEffect(() => {
    let cancelled = false;
    void loadSettingsCompanies(spreadsheetId, signedIn, (rows) => {
      if (!cancelled) setCompanies(rows);
    }).then((rows) => {
      if (!cancelled) setCompanies(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [spreadsheetId, signedIn]);

  const refreshCompanies = useCallback(async () => {
    const rows = await ensureCompaniesWithSheet(spreadsheetId, signedIn, {
      reconcile: Boolean(signedIn && spreadsheetId.trim()),
    });
    setCompanies(rows);
    return rows;
  }, [spreadsheetId, signedIn]);

  return { companies, setCompanies, refreshCompanies };
}