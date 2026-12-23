import { composeAddress } from "@/lib/geo/structured-address";
import { catalogPartyByName } from "@/lib/parties/catalog-party";
import {
  branchFieldsForForm,
  foldBranchNameIntoBranch,
  parseBranchFromText,
  type PartyBranchFields,
} from "@/lib/party-branch";
import type { PoLaunchReferenceDoc } from "@/lib/po/types";
import type { PoCatalogItem } from "@/lib/sheets/google";

export type ReferenceQuoteSuggestOption = {
  /** แถวหลักในรายการ — เลขที่ใบเสนอราคาเท่านั้น */
  name: string;
  docNumber: string;
  /** แถวรอง — ชื่อซัพพลายเออร์ */
  supplierHint: string;
  /** ค้นหาด้วยเลขที่ ชื่อซัพพลายเออร์ หรือชื่อไฟล์ */
  searchText: string;
};

function addQuoteOption(
  map: Map<string, ReferenceQuoteSuggestOption>,
  docNumber: string,
  searchParts: string[],
  supplierHint: string,
) {
  const num = docNumber.trim();
  if (!num || map.has(num)) return;
  const parts = searchParts.map((part) => part.trim()).filter(Boolean);
  if (!parts.length) return;
  map.set(num, {
    docNumber: num,
    name: num,
    supplierHint: supplierHint.trim(),
    searchText: parts.join(" "),
  });
}

export function referenceQuoteSuggestOptions(
  referenceDocs: PoLaunchReferenceDoc[] | undefined,
  sheetQuoteRows: Record<string, string>[] | undefined,
): ReferenceQuoteSuggestOption[] {
  const map = new Map<string, ReferenceQuoteSuggestOption>();

  for (const doc of referenceDocs ?? []) {
    if (doc.docType === "bill") continue;
    const num = doc.docNumber?.trim();
    if (!num) continue;
    const seller = doc.seller?.trim() ?? "";
    addQuoteOption(map, num, [num, seller, doc.fileName ?? ""], seller);
  }

  for (const row of sheetQuoteRows ?? []) {
    if ((row.doc_type ?? "").trim() === "bill") continue;
    const num = (row.doc_number ?? "").trim();
    if (!num) continue;
    const seller = (row.supplier_name ?? "").trim();
    addQuoteOption(map, num, [num, seller], seller);
  }

  return [...map.values()].sort((left, right) => left.docNumber.localeCompare(right.docNumber, "th"));
}

function normalizeRefDocNumber(value: string): string {
  return value.trim().replace(/\s+/g, "").toLowerCase();
}

function rowMatchesRefNumbers(row: Record<string, string>, keys: ReadonlySet<string>): boolean {
  const candidates = [(row.doc_number ?? ""), (row.reference_no ?? ""), (row.doc_id ?? "")];
  return candidates.some((candidate) => keys.has(normalizeRefDocNumber(candidate)));
}

function branchFromSupplierRow(row: Record<string, string> | undefined): PartyBranchFields | null {
  if (!row) return null;
  const fields = branchFieldsForForm(
    foldBranchNameIntoBranch((row.branch ?? "").trim(), (row.branch_name ?? "").trim()),
    (row.branch_code ?? "").trim(),
  );
  return fields.branch || fields.branchCode ? fields : null;
}

function branchFromCapturedQuoteRow(
  row: Record<string, string>,
  supplierRows?: Record<string, string>[],
): PartyBranchFields {
  let branch = foldBranchNameIntoBranch(
    (row.seller_branch ?? "").trim(),
    (row.seller_branch_name ?? "").trim(),
  );
  let branchCode = (row.seller_branch_code ?? "").trim();
  const sellerAddress = composeAddress(row, "seller_") || (row.seller_address ?? "").trim();
  if (!branch && !branchCode) {
    const parsed = parseBranchFromText(
      [(row.seller_branch_extra ?? "").trim(), (row.supplier_name ?? "").trim(), sellerAddress]
        .filter(Boolean)
        .join(" "),
    );
    branch = parsed.branch;
    branchCode = parsed.branchCode;
  }
  if (!branch && !branchCode && supplierRows?.length) {
    const supplierId = (row.supplier_id ?? "").trim();
    const supplierName = (row.supplier_name ?? "").trim();
    const supplier =
      (supplierId && supplierRows.find((entry) => (entry.supplier_id ?? "").trim() === supplierId))
      || supplierRows.find((entry) => (entry.supplier_name ?? "").trim() === supplierName);
    const fromSupplier = branchFromSupplierRow(supplier);
    if (fromSupplier) return fromSupplier;
  }
  return branchFieldsForForm(branch, branchCode);
}

export type ReferenceQuoteBranchOptions = {
  altNumbers?: string[];
  supplierRows?: Record<string, string>[];
  launchBranch?: { branch?: string; branchCode?: string };
  sellerHint?: { name?: string; address?: string };
};

export function referenceQuoteBranchForNumber(
  referenceDocs: PoLaunchReferenceDoc[] | undefined,
  sheetQuoteRows: Record<string, string>[] | undefined,
  docNumber: string,
  options?: ReferenceQuoteBranchOptions,
): PartyBranchFields {
  const keys = new Set(
    [docNumber, ...(options?.altNumbers ?? [])]
      .map((value) => normalizeRefDocNumber(value))
      .filter(Boolean),
  );

  if (keys.size > 0) {
    for (const row of sheetQuoteRows ?? []) {
      if ((row.doc_type ?? "").trim() === "bill") continue;
      if (!rowMatchesRefNumbers(row, keys)) continue;
      const fields = branchFromCapturedQuoteRow(row, options?.supplierRows);
      if (fields.branch || fields.branchCode) return fields;
    }

    for (const doc of referenceDocs ?? []) {
      if (doc.docType === "bill") continue;
      if (!keys.has(normalizeRefDocNumber(doc.docNumber ?? ""))) continue;
      const fields = branchFieldsForForm(doc.sellerBranch?.trim() ?? "", doc.sellerBranchCode?.trim() ?? "");
      if (fields.branch || fields.branchCode) return fields;
    }
  }

  const launchFields = branchFieldsForForm(
    options?.launchBranch?.branch?.trim() ?? "",
    options?.launchBranch?.branchCode?.trim() ?? "",
  );
  if (launchFields.branch || launchFields.branchCode) return launchFields;

  const parsed = parseBranchFromText(
    [options?.sellerHint?.name ?? "", options?.sellerHint?.address ?? ""].filter(Boolean).join(" "),
  );
  const hinted = branchFieldsForForm(parsed.branch, parsed.branchCode);
  if (hinted.branch || hinted.branchCode) return hinted;

  return { branch: "", branchCode: "" };
}

export function referenceQuoteSupplierForNumber(
  options: ReferenceQuoteSuggestOption[],
  docNumber: string,
): string {
  const key = docNumber.trim();
  if (!key) return "";
  return options.find((row) => row.docNumber === key)?.supplierHint.trim() ?? "";
}

export function catalogItemsForReferenceSupplier(
  items: readonly PoCatalogItem[],
  supplierHint: string,
  partyOptions: readonly { name: string }[],
): PoCatalogItem[] {
  const hint = supplierHint.trim();
  if (!hint) return [...items];
  const canonical = catalogPartyByName(hint, partyOptions)?.name.trim() || hint;
  const accept = new Set([hint, canonical]);
  return items.filter((item) => accept.has(item.supplierName.trim()));
}