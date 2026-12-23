import { composeAddress } from "@/lib/geo/structured-address";
import { TAB_NAMES } from "@/constants/sheets";
import { matchesCompany } from "@/lib/companies/own-party";
import { mergeCatalogParty } from "@/lib/parties/catalog-party";
import {
  companyIdentitiesFromRows,
  filterOwnCompaniesFromVendors,
} from "@/lib/parties/catalog-vendors";
import { contactPersonOnly } from "@/lib/parties/seller-from-draft";
import { allIssuedDocumentTabTitles } from "@/lib/sheets/issued-doc-tabs";
import { issuedSalesDocTableRows } from "@/lib/sheets/issued-sales-table";
import { tokenKey } from "@/lib/sheets/quota";
import { batchRead, catalogEpoch } from "@/lib/sheets/google-sheets-client";
import { tableRows } from "@/lib/sheets/google-workbook-core";

export type PoCatalogSupplier = {
  id: string;
  name: string;
  address: string;
  taxId: string;
  phone: string;
  email: string;
  contact: string;
  branch?: string;
  branchCode?: string;
  branchName?: string;
};

export type PoCatalogItem = {
  name: string;
  unit: string;
  unitPrice: string;
  supplierId: string;
  supplierName: string;
  sku?: string;
  spec?: string;
};

export type PoCatalogCustomer = {
  id: string;
  name: string;
  address: string;
  taxId: string;
  phone: string;
  email: string;
  contact: string;
  branch?: string;
  branchCode?: string;
  branchName?: string;
};

type PoCatalogBundle = {
  suppliers: PoCatalogSupplier[];
  items: PoCatalogItem[];
  customers: PoCatalogCustomer[];
  /** หนึ่งแถวต่อแถวชีต suppliers — รองรับหลายสาขาชื่อเดียวกัน */
  supplierTabParties: PoCatalogSupplier[];
  /** หนึ่งแถวต่อแถวชีต customers */
  customerTabParties: PoCatalogCustomer[];
};

const CATALOG_CACHE_MS = 20_000;
const catalogCache = new Map<string, { at: number; value: PoCatalogBundle }>();
const catalogInflight = new Map<string, Promise<PoCatalogBundle>>();

function poCatalogCacheKey(token: string, spreadsheetId: string): string {
  return `${tokenKey(token)}:${spreadsheetId}:catalog`;
}

function catalogBranch(row: Record<string, string>, prefix = ""): Pick<PoCatalogSupplier, "branch" | "branchCode" | "branchName"> {
  return {
    branch: (row[`${prefix}branch`] ?? "").trim(),
    branchCode: (row[`${prefix}branch_code`] ?? "").trim(),
    branchName: (row[`${prefix}branch_name`] ?? "").trim(),
  };
}

function pickCatalogContact(current: string, ...candidates: string[]): string {
  const kept = contactPersonOnly(current);
  if (kept) return kept;
  for (const raw of candidates) {
    const next = contactPersonOnly(raw);
    if (next) return next;
  }
  return "";
}

/** Seller and line choices for the purchase-order form. */
export function readPoCatalog(
  token: string,
  spreadsheetId: string,
): Promise<PoCatalogBundle> {
  const key = poCatalogCacheKey(token, spreadsheetId);
  const cached = catalogCache.get(key);
  if (cached && Date.now() - cached.at < CATALOG_CACHE_MS) return Promise.resolve(cached.value);
  const pending = catalogInflight.get(key);
  if (pending) return pending;
  const epoch = catalogEpoch.get(key) ?? 0;
  const run = loadPoCatalog(token, spreadsheetId)
    .then((value) => {
      if ((catalogEpoch.get(key) ?? 0) === epoch) catalogCache.set(key, { at: Date.now(), value });
      return value;
    })
    .finally(() => {
      if (catalogInflight.get(key) === run) catalogInflight.delete(key);
    });
  catalogInflight.set(key, run);
  return run;
}

async function loadPoCatalog(
  token: string,
  spreadsheetId: string,
): Promise<PoCatalogBundle> {
  const values = await batchRead(token, spreadsheetId, [
    TAB_NAMES.suppliers,
    TAB_NAMES.customers,
    TAB_NAMES.companies,
    ...allIssuedDocumentTabTitles(),
    TAB_NAMES.salesDocs,
    TAB_NAMES.quotes,
    TAB_NAMES.lines,
  ]);
  const suppliers = tableRows(values.get(TAB_NAMES.suppliers) ?? []);
  const customerRows = tableRows(values.get(TAB_NAMES.customers) ?? []);
  const salesDocs = issuedSalesDocTableRows(values);
  const companyRows = tableRows(values.get(TAB_NAMES.companies) ?? []);
  const quotes = tableRows(values.get(TAB_NAMES.quotes) ?? []);
  const lines = tableRows(values.get(TAB_NAMES.lines) ?? []);
  const ownCompanies = companyIdentitiesFromRows(companyRows);
  const isBuyerCompany = (name: string, taxId = "") =>
    ownCompanies.length > 0 && matchesCompany(name, taxId, ownCompanies);
  const supplierTabParties: PoCatalogSupplier[] = [];
  const byName = new Map<string, PoCatalogSupplier>();
  for (const row of suppliers) {
    const name = (row.supplier_name ?? "").trim();
    if (!name || isBuyerCompany(name, row.tax_id ?? "")) continue;
    const party: PoCatalogSupplier = {
      id: row.supplier_id ?? "",
      name,
      address: composeAddress(row),
      taxId: (row.tax_id ?? "").trim(),
      phone: (row.phone ?? "").trim(),
      email: (row.email ?? "").trim(),
      contact: "",
      ...catalogBranch(row),
    };
    supplierTabParties.push(party);
    const current = byName.get(name);
    byName.set(name, current ? mergeCatalogParty(current, party) : party);
  }
  for (const row of quotes) {
    const name = (row.supplier_name ?? "").trim();
    if (!name || isBuyerCompany(name, row.seller_tax_id ?? "")) continue;
    const current = byName.get(name) ?? { id: row.supplier_id ?? "", name, address: "", taxId: "", phone: "", email: "", contact: "" };
    byName.set(name, {
      ...current,
      address: current.address || composeAddress(row, "seller_"),
      taxId: current.taxId || (row.seller_tax_id ?? "").trim(),
      phone: current.phone || (row.seller_phone ?? "").trim() || (row.seller_mobile ?? "").trim(),
      email: current.email || (row.seller_email ?? "").trim(),
      contact: pickCatalogContact(current.contact, row.salesperson ?? ""),
      branch: current.branch || catalogBranch(row, "seller_").branch,
      branchCode: current.branchCode || catalogBranch(row, "seller_").branchCode,
      branchName: current.branchName || catalogBranch(row, "seller_").branchName,
    });
  }
  for (const row of salesDocs) {
    if ((row.counterparty_role ?? "").trim() !== "vendor") continue;
    const name = (row.counterparty_name ?? "").trim();
    if (!name || isBuyerCompany(name, row.counterparty_tax_id ?? "")) continue;
    const current = byName.get(name) ?? {
      id: row.counterparty_id ?? "",
      name,
      address: "",
      taxId: "",
      phone: "",
      email: "",
      contact: "",
    };
    byName.set(name, {
      ...current,
      address: current.address || composeAddress(row, "counterparty_"),
      taxId: current.taxId || (row.counterparty_tax_id ?? "").trim(),
      phone: current.phone || (row.counterparty_phone ?? "").trim(),
      email: current.email || (row.counterparty_email ?? "").trim(),
      contact: pickCatalogContact(current.contact, row.counterparty_contact ?? ""),
      branch: current.branch || catalogBranch(row, "counterparty_").branch,
      branchCode: current.branchCode || catalogBranch(row, "counterparty_").branchCode,
      branchName: current.branchName || catalogBranch(row, "counterparty_").branchName,
    });
  }
  const supplierNameById = new Map<string, string>();
  for (const row of suppliers) {
    const id = (row.supplier_id ?? "").trim();
    const name = (row.supplier_name ?? "").trim();
    if (id && name) supplierNameById.set(id, name);
  }
  for (const row of quotes) {
    const id = (row.supplier_id ?? "").trim();
    const name = (row.supplier_name ?? "").trim();
    if (id && name && !supplierNameById.has(id)) supplierNameById.set(id, name);
  }
  const docSupplier = new Map<string, { id: string; name: string }>();
  for (const row of quotes) {
    const docId = (row.doc_id ?? "").trim();
    if (!docId) continue;
    docSupplier.set(docId, { id: (row.supplier_id ?? "").trim(), name: (row.supplier_name ?? "").trim() });
  }
  const customerTabParties: PoCatalogCustomer[] = [];
  const byCustomer = new Map<string, PoCatalogCustomer>();
  for (const row of customerRows) {
    const name = (row.customer_name ?? "").trim();
    if (!name) continue;
    const party: PoCatalogCustomer = {
      id: (row.customer_id ?? "").trim() || name,
      name,
      address: composeAddress(row),
      taxId: (row.tax_id ?? "").trim(),
      phone: (row.phone ?? "").trim(),
      email: (row.email ?? "").trim(),
      contact: "",
      ...catalogBranch(row),
    };
    customerTabParties.push(party);
    const current = byCustomer.get(name);
    byCustomer.set(name, current ? mergeCatalogParty(current, party) : party);
  }
  for (const row of salesDocs) {
    if ((row.counterparty_role ?? "").trim() !== "customer") continue;
    const name = (row.counterparty_name ?? "").trim();
    if (!name) continue;
    const current = byCustomer.get(name) ?? {
      id: row.counterparty_id ?? "",
      name,
      address: "",
      taxId: "",
      phone: "",
      email: "",
      contact: "",
    };
    byCustomer.set(name, {
      ...current,
      address: current.address || composeAddress(row, "counterparty_"),
      taxId: current.taxId || (row.counterparty_tax_id ?? "").trim(),
      phone: current.phone || (row.counterparty_phone ?? "").trim(),
      email: current.email || (row.counterparty_email ?? "").trim(),
      contact: pickCatalogContact(current.contact, row.counterparty_contact ?? ""),
      branch: current.branch || catalogBranch(row, "counterparty_").branch,
      branchCode: current.branchCode || catalogBranch(row, "counterparty_").branchCode,
      branchName: current.branchName || catalogBranch(row, "counterparty_").branchName,
    });
  }
  for (const row of companyRows) {
    const name = (row.company_name ?? "").trim();
    if (!name) continue;
    byCustomer.set(name, {
      id: (row.company_id ?? "").trim() || name,
      name,
      address: composeAddress(row),
      taxId: (row.tax_id ?? "").trim(),
      phone: (row.phone ?? "").trim(),
      email: (row.email ?? "").trim(),
      contact: "",
      ...catalogBranch(row),
    });
  }
  for (const row of quotes) {
    const name = (row.customer_name ?? "").trim();
    if (!name) continue;
    const current = byCustomer.get(name) ?? { id: name, name, address: "", taxId: "", phone: "", email: "", contact: "" };
    byCustomer.set(name, {
      ...current,
      address: current.address || composeAddress(row, "customer_"),
      taxId: current.taxId || (row.customer_tax_id ?? "").trim(),
      phone: current.phone || (row.customer_phone ?? "").trim(),
      email: current.email || (row.customer_email ?? "").trim(),
      contact: pickCatalogContact(current.contact, row.salesperson ?? ""),
      branch: current.branch || catalogBranch(row, "customer_").branch,
      branchCode: current.branchCode || catalogBranch(row, "customer_").branchCode,
      branchName: current.branchName || catalogBranch(row, "customer_").branchName,
    });
  }

  const items = new Map<string, PoCatalogItem>();
  for (const row of lines) {
    const name = (row.item_name ?? "").trim();
    if (!name) continue;
    const fromDoc = docSupplier.get((row.doc_id ?? "").trim());
    const supplierId = (row.supplier_id ?? "").trim() || fromDoc?.id || "";
    const supplierName = supplierNameById.get(supplierId) || fromDoc?.name || "";
    const key = `${supplierId}\n${name}`;
    const prev = items.get(key);
    items.set(key, {
      name,
      supplierId,
      supplierName,
      unit: (row.standard_unit ?? "").trim() || (row.original_unit ?? "").trim() || prev?.unit || "",
      unitPrice: (row.printed_unit_price ?? "").trim() || (row.effective_unit_price ?? "").trim() || prev?.unitPrice || "",
      sku: (row.sku ?? "").trim() || prev?.sku || "",
      spec: (row.spec ?? "").trim() || prev?.spec || "",
    });
  }
  const supplierList = filterOwnCompaniesFromVendors([...byName.values()], ownCompanies).sort((a, b) =>
    a.name.localeCompare(b.name, "th"),
  );
  const supplierTabList = filterOwnCompaniesFromVendors(supplierTabParties, ownCompanies).sort((a, b) =>
    a.name.localeCompare(b.name, "th") || branchVariantSortKey(a).localeCompare(branchVariantSortKey(b), "th"),
  );
  const customerList = [...byCustomer.values()].sort((a, b) => a.name.localeCompare(b.name, "th"));
  const customerTabList = [...customerTabParties].sort(
    (a, b) => a.name.localeCompare(b.name, "th") || branchVariantSortKey(a).localeCompare(branchVariantSortKey(b), "th"),
  );
  return {
    suppliers: supplierList,
    items: [...items.values()].sort((a, b) => a.name.localeCompare(b.name, "th")),
    customers: customerList,
    supplierTabParties: supplierTabList,
    customerTabParties: customerTabList,
  };
}

function branchVariantSortKey(row: { branch?: string; branchCode?: string; branchName?: string }): string {
  return `${(row.branch ?? "").trim()}|${(row.branchCode ?? "").trim()}|${(row.branchName ?? "").trim()}`;
}
