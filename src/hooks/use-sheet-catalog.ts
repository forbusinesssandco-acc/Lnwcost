"use client";

import { useEffect, useState } from "react";
import { cachedClientFetch } from "@/lib/sheets/client-fetch-cache";
import type { PoCatalogCustomer, PoCatalogItem, PoCatalogSupplier } from "@/lib/sheets/google";

type CatalogPayload = {
  suppliers: PoCatalogSupplier[];
  customers: PoCatalogCustomer[];
  items: PoCatalogItem[];
  supplierTabParties: PoCatalogSupplier[];
  customerTabParties: PoCatalogCustomer[];
};

const emptyCatalog = (): CatalogPayload => ({
  suppliers: [],
  customers: [],
  items: [],
  supplierTabParties: [],
  customerTabParties: [],
});

function fetchSheetCatalog(spreadsheetId: string): Promise<CatalogPayload> {
  const id = spreadsheetId.trim();
  return cachedClientFetch(`sheet:${id}:catalog`, async () => {
    const response = await fetch(`/api/sheets/catalog?spreadsheetId=${encodeURIComponent(id)}`);
    if (!response.ok) return emptyCatalog();
    const data = (await response.json().catch(() => null)) as {
      suppliers?: PoCatalogSupplier[];
      items?: PoCatalogItem[];
      customers?: PoCatalogCustomer[];
      supplierTabParties?: PoCatalogSupplier[];
      customerTabParties?: PoCatalogCustomer[];
    } | null;
    return {
      suppliers: data?.suppliers ?? [],
      customers: data?.customers ?? [],
      items: data?.items ?? [],
      supplierTabParties: data?.supplierTabParties ?? [],
      customerTabParties: data?.customerTabParties ?? [],
    };
  });
}

export function useSheetCatalog(signedIn: boolean, spreadsheetId: string) {
  const [suppliers, setSuppliers] = useState<PoCatalogSupplier[]>([]);
  const [customers, setCustomers] = useState<PoCatalogCustomer[]>([]);
  const [items, setItems] = useState<PoCatalogItem[]>([]);
  const [supplierTabParties, setSupplierTabParties] = useState<PoCatalogSupplier[]>([]);
  const [customerTabParties, setCustomerTabParties] = useState<PoCatalogCustomer[]>([]);

  useEffect(() => {
    if (!signedIn || !spreadsheetId) {
      queueMicrotask(() => {
        setSuppliers([]);
        setCustomers([]);
        setItems([]);
        setSupplierTabParties([]);
        setCustomerTabParties([]);
      });
      return;
    }
    let cancelled = false;
    void fetchSheetCatalog(spreadsheetId)
      .then((data) => {
        if (cancelled) return;
        setSuppliers(data.suppliers);
        setCustomers(data.customers);
        setItems(data.items);
        setSupplierTabParties(data.supplierTabParties);
        setCustomerTabParties(data.customerTabParties);
      })
      .catch(() => {
        if (!cancelled) {
          setSuppliers([]);
          setCustomers([]);
          setItems([]);
          setSupplierTabParties([]);
          setCustomerTabParties([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn, spreadsheetId]);

  return { suppliers, customers, items, supplierTabParties, customerTabParties };
}