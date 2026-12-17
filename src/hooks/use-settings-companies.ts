"use client";

import { useCallback, useEffect, useState } from "react";
import type { CompanyRecord } from "@/lib/companies/store";
import {
  ensureCompaniesWithSheet,
  LinkedSheetNotFoundError,
  loadSettingsCompanies,
} from "@/lib/sheets/pull-companies";
import { listCompanies } from "@/lib/companies/store";

export function useSettingsCompanies(
  spreadsheetId: string,
  signedIn: boolean,
  options?: { onSheetNotFound?: (spreadsheetId: string) => void },
) {
  const [companies, setCompanies] = useState<CompanyRecord[]>([]);
  const onSheetNotFound = options?.onSheetNotFound;

  useEffect(() => {
    let cancelled = false;
    void loadSettingsCompanies(
      spreadsheetId,
      signedIn,
      (rows) => {
        if (!cancelled) setCompanies(rows);
      },
      onSheetNotFound,
    ).then((rows) => {
      if (!cancelled) setCompanies(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [spreadsheetId, signedIn, onSheetNotFound]);

  const refreshCompanies = useCallback(async () => {
    try {
      const rows = await ensureCompaniesWithSheet(spreadsheetId, signedIn, {
        reconcile: Boolean(signedIn && spreadsheetId.trim()),
      });
      setCompanies(rows);
      return rows;
    } catch (error) {
      if (error instanceof LinkedSheetNotFoundError) {
        onSheetNotFound?.(error.spreadsheetId);
        const rows = await listCompanies();
        setCompanies(rows);
        return rows;
      }
      throw error;
    }
  }, [spreadsheetId, signedIn, onSheetNotFound]);

  return { companies, setCompanies, refreshCompanies };
}