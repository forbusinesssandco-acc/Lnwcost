"use client";

import { useEffect, useState } from "react";
import type { PoCatalogCustomer, PoCatalogItem, PoCatalogSupplier } from "@/lib/sheets/google";

export function useSheetCatalog(signedIn: boolean, spreadsheetId: string) {
  const [suppliers, setSuppliers] = useState<PoCatalogSupplier[]>([]);
  const [customers, setCustomers] = useState<PoCatalogCustomer[]>([]);
  const [items, setItems] = useState<PoCatalogItem[]>([]);

  useEffect(() => {
    if (!signedIn || !spreadsheetId) {
      setSuppliers([]);
      setCustomers([]);
      setItems([]);
      return;
    }
    let cancelled = false;
    void fetch(`/api/sheets/catalog?spreadsheetId=${encodeURIComponent(spreadsheetId)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then(
        (
          data: {
            suppliers?: PoCatalogSupplier[];
            items?: PoCatalogItem[];
            customers?: PoCatalogCustomer[];
          } | null,
        ) => {
          if (cancelled || !data) return;
          setSuppliers(data.suppliers ?? []);
          setCustomers(data.customers ?? []);
          setItems(data.items ?? []);
        },
      )
      .catch(() => {
        if (!cancelled) {
          setSuppliers([]);
          setCustomers([]);
          setItems([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn, spreadsheetId]);

  return { suppliers, customers, items };
}