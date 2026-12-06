import { emptyDraft, newLine } from "@/lib/draft";
import { sha256Hex } from "@/lib/hash";
import { getQueueItem, putQueueItem, queueId } from "@/lib/offline/db";
import {
  QUICK_COMPARE_ARCHIVE_NOTE,
  QUICK_COMPARE_ARCHIVE_NOTE_WITH_VAT,
  analyzeQuickCompare,
  formatQuickCompareAmount,
  quickComparePreVatFromGross,
  type QuickCompareRowInput,
} from "@/lib/quick-compare";

function optionLetter(index: number): string {
  if (index >= 1 && index <= 26) return String.fromCharCode(64 + index);
  return String(index);
}

/** Rebuild quick-compare rows from queue drafts archived via `archiveQuickCompareToQueue`. */
export async function loadQuickCompareRowsFromQueue(queueIds: string[]): Promise<QuickCompareRowInput[]> {
  const rows: QuickCompareRowInput[] = [];
  let index = 0;
  for (const id of queueIds) {
    index += 1;
    const item = await getQueueItem(id);
    if (!item) continue;
    const draft = item.draft;
    const line = draft.lines[0];
    const storedTotal = draft.statedTotal?.trim() || line?.amount?.trim() || "";
    const preVatRaw =
      draft.note === QUICK_COMPARE_ARCHIVE_NOTE_WITH_VAT && draft.referenceNo?.trim()
        ? draft.referenceNo.trim()
        : storedTotal;
    const quantityRaw = line?.quantity?.trim() || "";
    rows.push({
      id: crypto.randomUUID(),
      name: draft.supplierName.trim() || optionLetter(index),
      totalPrice: preVatRaw ? formatQuickCompareAmount(preVatRaw) || preVatRaw : "",
      quantity: quantityRaw ? formatQuickCompareAmount(quantityRaw) || quantityRaw : "",
    });
  }
  return rows;
}

export async function archiveQuickCompareToQueue(
  rows: QuickCompareRowInput[],
  accountId: string,
  options: { addVat?: boolean } = {},
): Promise<string[]> {
  const outcome = analyzeQuickCompare(rows);
  if (outcome.lines.length === 0) return [];

  const ids: string[] = [];
  for (const row of rows) {
    const analyzed = outcome.lines.find((line) => line.id === row.id);
    if (!analyzed) continue;

    const fieldTotal = formatQuickCompareAmount(row.totalPrice) || row.totalPrice.trim();
    const quantity = row.quantity.trim();
    if (!fieldTotal || !quantity) continue;

    const addVat = options.addVat === true;
    const displayTotal = fieldTotal;
    const preVat = addVat ? quickComparePreVatFromGross(fieldTotal) ?? fieldTotal : fieldTotal;
    if (!displayTotal) continue;

    const hash = await sha256Hex(new TextEncoder().encode(`quick-compare:${crypto.randomUUID()}`));
    const id = queueId(accountId, hash);
    if (await getQueueItem(id)) continue;

    const draft = emptyDraft(hash, "manual");
    draft.docType = "quote";
    draft.supplierName = row.name.trim() || "ไม่ระบุ";
    draft.vatMode = "none";
    draft.statedTotal = displayTotal;
    draft.note = addVat ? QUICK_COMPARE_ARCHIVE_NOTE_WITH_VAT : QUICK_COMPARE_ARCHIVE_NOTE;
    if (addVat) draft.referenceNo = formatQuickCompareAmount(preVat) || preVat;
    const line = newLine();
    line.name = "รายการเทียบเร็ว";
    line.quantity = quantity;
    line.amount = displayTotal;
    draft.lines = [line];

    await putQueueItem({
      id,
      accountId,
      hash,
      status: "queued",
      fileName: "",
      mimeType: "",
      draft,
      updatedAt: new Date().toISOString(),
    });
    ids.push(id);
  }

  return ids;
}