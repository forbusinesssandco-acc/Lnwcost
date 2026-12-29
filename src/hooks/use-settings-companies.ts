"use client";

import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";
import type { CompanyRecord } from "@/lib/companies/store";
import {
  ensureCompaniesWithSheet,
  LinkedSheetNotFoundError,
  loadSettingsCompanies,
} from "@/lib/sheets/pull-companies";
import { listCompanies, peekCachedCompaniesList } from "@/lib/companies/store";

export function useSettingsCompanies(
  spreadsheetId: string,
  signedIn: boolean,
  accountId: string,
  options?: { onSheetNotFound?: (spreadsheetId: string) => void },
) {
  const [companyState, setCompanyState] = useState<{ accountId: string; rows: CompanyRecord[] }>(() => ({
    accountId,
    rows: accountId ? peekCachedCompaniesList(accountId) ?? [] : [],
  }));
  const companies = companyState.accountId === accountId ? companyState.rows : [];
  const setCompanies: Dispatch<SetStateAction<CompanyRecord[]>> = useCallback((next) => {
    setCompanyState((current) => ({
      accountId,
      rows: typeof next === "function" ? next(current.accountId === accountId ? current.rows : []) : next,
    }));
  }, [accountId]);
  const onSheetNotFound = options?.onSheetNotFound;

  useEffect(() => {
    let cancelled = false;
    if (accountId) {
      const cached = peekCachedCompaniesList(accountId);
      if (cached?.length) {
        queueMicrotask(() => {
          if (!cancelled) setCompanyState({ accountId, rows: cached });
        });
      }
    }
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
  }, [spreadsheetId, signedIn, accountId, onSheetNotFound, setCompanies]);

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
  }, [spreadsheetId, signedIn, onSheetNotFound, setCompanies]);

  return { companies, setCompanies, refreshCompanies };
}
