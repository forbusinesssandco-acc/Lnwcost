import { assignDocumentFacts } from "@/lib/draft";
import { detachOwnCompany, type CompanyIdentity } from "@/lib/companies/own-party";
import { putQueueItem, type QueueRecord } from "@/lib/offline/db";
import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";
import { resolveSellerParty } from "@/lib/parties/seller-from-draft";

/** เพิ่มเมื่อปรับอ่านเลเยอร์ PDF บนหน้าหลัก — บังคับแปลงคิวใหม่ */
export const IMPORT_LAYOUT_PARSE_REFILL_REV = 2;

const CYRILLIC_IN_THAI = /[\u0400-\u04FF]/;

function lineAmountSum(draft: QueueRecord["draft"]): number {
  return draft.lines.reduce((sum, line) => {
    const n = Number.parseFloat((line.amount ?? "").replace(/,/g, ""));
    return sum + (Number.isFinite(n) ? n : 0);
  }, 0);
}

function layoutParseLooksStale(draft: QueueRecord["draft"]): boolean {
  if (draft.lines.some((line) => /CUSTOMER|Quote\s*Number|Payment\s*trem/i.test(line.name))) return true;
  if (draft.lines.some((line) => CYRILLIC_IN_THAI.test(line.name))) return true;
  if (draft.lines.length <= 1 && Number.parseFloat(draft.statedTotal.replace(/,/g, "")) > 0) return true;
  const stated = Number.parseFloat(draft.statedTotal.replace(/,/g, ""));
  if (stated > 0 && draft.lines.length > 1) {
    const sum = lineAmountSum(draft);
    if (sum > 0 && Math.abs(sum - stated) > stated * 0.02 && Math.abs(sum * 1.07 - stated) > stated * 0.02) {
      return true;
    }
  }
  return false;
}

export async function refillImportLayoutParse(
  item: QueueRecord,
  companies: CompanyIdentity[],
): Promise<QueueRecord> {
  if (!/\.pdf$/i.test(item.fileName) || !layoutParseLooksStale(item.draft)) return item;
  const file = item.blob ?? item.previewBlob;
  if (!file) return item;
  const bytes = await file.arrayBuffer();
  const { pdfLayoutPlainText } = await import("@/lib/pdf/layout-text");
  const { pdfPlainText } = await import("@/lib/pdf/client-render");
  const plain =
    (await pdfLayoutPlainText(new Uint8Array(bytes)).catch(() => "")) ||
    (await pdfPlainText(bytes).catch(() => ""));
  if (!plain.trim()) return item;
  const parsed = parseProcurementMarkdown(plain);
  if (parsed.lines.length < item.draft.lines.length) return item;

  const draft = detachOwnCompany(
    {
      ...item.draft,
      lines: parsed.lines,
      statedTotal: parsed.meta.statedTotal !== "0" ? parsed.meta.statedTotal : item.draft.statedTotal,
      vatMode: parsed.meta.vatMode,
      billDiscount: parsed.meta.billDiscount,
      docType: parsed.meta.docType,
      docNumber: parsed.meta.docNumber?.trim() || item.draft.docNumber,
    },
    companies,
  );
  assignDocumentFacts(draft, parsed.meta);
  const party = resolveSellerParty(draft, item.fileName, companies);
  if (party.name) draft.supplierName = party.name;

  const next = { ...item, draft, updatedAt: new Date().toISOString() };
  await putQueueItem(next);
  return next;
}