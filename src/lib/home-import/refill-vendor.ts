import { detachOwnCompany, type CompanyIdentity } from "@/lib/companies/own-party";
import { mergeVendorFields } from "@/lib/import/merge-vendor-fields";
import { putQueueItem, type QueueRecord } from "@/lib/offline/db";
import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";
import { resolveSellerParty } from "@/lib/parties/seller-from-draft";

export async function refillMissingVendor(
  item: QueueRecord,
  companies: CompanyIdentity[],
  spreadsheetId: string,
): Promise<QueueRecord> {
  const current = resolveSellerParty(detachOwnCompany(item.draft, companies), item.fileName, companies);
  const missingBranch = !(item.draft.sellerBranch ?? "").trim();
  if (current.name && !missingBranch) return item;
  const file = item.blob ?? item.previewBlob;
  if (!file) return item;
  const bytes = await file.arrayBuffer();
  let draft = detachOwnCompany(item.draft, companies);
  const { pdfPlainText } = await import("@/lib/pdf/client-render");
  const plain = await pdfPlainText(bytes.slice(0)).catch(() => "");
  if (plain.trim()) {
    const parsed = parseProcurementMarkdown(plain);
    draft = detachOwnCompany(
      mergeVendorFields(draft, {
        lines: draft.lines,
        warnings: [],
        note: draft.note,
        supplierName: current.name ? undefined : parsed.meta.supplierName,
        sellerAddress: current.name ? undefined : parsed.meta.sellerAddress,
        sellerBranch: parsed.meta.sellerBranch,
        sellerBranchCode: parsed.meta.sellerBranchCode,
        sellerBranchExtra: parsed.meta.sellerBranchExtra,
        customerBranch: parsed.meta.customerBranch,
        customerBranchCode: parsed.meta.customerBranchCode,
        sellerTaxId: current.name ? undefined : parsed.meta.sellerTaxId,
        sellerPhone: current.name ? undefined : parsed.meta.sellerPhone,
        sellerMobile: current.name ? undefined : parsed.meta.sellerMobile,
        sellerEmail: current.name ? undefined : parsed.meta.sellerEmail,
        salesperson: current.name ? undefined : parsed.meta.salesperson,
      }),
      companies,
    );
  }
  if (current.name && (draft.sellerBranch ?? "").trim()) {
    const next = { ...item, draft, updatedAt: new Date().toISOString() };
    await putQueueItem(next);
    return next;
  }
  if (current.name) return item;
  let party = resolveSellerParty(draft, item.fileName, companies);
  if (!party.name && spreadsheetId) {
    const taxIds = [...plain.matchAll(/(?<!\d)(\d{13})(?!\d)/g)].map((match) => match[1] ?? "");
    const response = await fetch(`/api/sheets/history?spreadsheetId=${encodeURIComponent(spreadsheetId)}`);
    const data = (await response.json().catch(() => ({}))) as {
      suppliers?: { supplierName?: string; taxId?: string }[];
    };
    const known = (data.suppliers ?? []).find((row) => {
      const tax = (row.taxId ?? "").replace(/\D/g, "");
      return tax.length === 13 && taxIds.includes(tax) && (row.supplierName ?? "").trim();
    });
    if (known?.supplierName) {
      draft.supplierName = known.supplierName.trim();
      if (!draft.sellerTaxId) draft.sellerTaxId = (known.taxId ?? "").replace(/\D/g, "");
      party = resolveSellerParty(draft, item.fileName, companies);
    }
  }
  if (party.name) draft.supplierName = party.name;
  if (!party.name && /\.pdf$/i.test(item.fileName)) {
    const { fillScannedPdfInBrowser } = await import("@/lib/ocr/scanned-pdf-client");
    if (await fillScannedPdfInBrowser(draft, bytes)) {
      const next = { ...item, draft, updatedAt: new Date().toISOString() };
      await putQueueItem(next);
      return next;
    }
  }
  if (!party.name) return item;
  const next = { ...item, draft, updatedAt: new Date().toISOString() };
  await putQueueItem(next);
  return next;
}