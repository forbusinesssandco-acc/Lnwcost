"use client";

import { useCallback, useEffect, useState } from "react";
import { analyzePrices, type PriceGroup } from "@/lib/compare";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";

export function usePriceGroups() {
  const sheets = useGoogleSheets();
  const [groups, setGroups] = useState<PriceGroup[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(() => {
    if (!sheets.signedIn || !sheets.spreadsheetId) {
      setGroups([]);
      return Promise.resolve();
    }
    setLoading(true);
    return fetch(`/api/sheets/history?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}`)
      .then((response) => response.json())
      .then((data: { error?: string; offers?: Parameters<typeof analyzePrices>[0] }) => {
        if (data.error) {
          setMessage(data.error);
          setGroups([]);
          return;
        }
        setMessage("");
        setGroups(analyzePrices(data.offers ?? []));
      })
      .finally(() => setLoading(false));
  }, [sheets.signedIn, sheets.spreadsheetId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { groups, message, loading, refresh, sheets };
}