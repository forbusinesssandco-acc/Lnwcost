import { emptyDraft, newLine } from "@/lib/draft";
import { sha256Hex } from "@/lib/hash";
import { getQueueItem, putQueueItem, queueId } from "@/lib/offline/db";
import {
  analyzeQuickCompare,
  formatQuickCompareAmount,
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
    const totalRaw = draft.statedTotal?.trim() || line?.amount?.trim() || "";
    const quantityRaw = line?.quantity?.trim() || "";
    rows.push({
      id: crypto.randomUUID(),
      name: draft.supplierName.trim() || optionLetter(index),
      totalPrice: totalRaw ? formatQuickCompareAmount(totalRaw) || totalRaw : "",
      quantity: quantityRaw ? formatQuickCompareAmount(quantityRaw) || quantityRaw : "",
    });
  }
  return rows;
}

export async function archiveQuickCompareToQueue(
  rows: QuickCompareRowInput[],
  accountId: string,
): Promise<string[]> {
  const outcome = analyzeQuickCompare(rows);
  if (outcome.lines.length === 0) return [];

  const ids: string[] = [];
  for (const row of rows) {
    const analyzed = outcome.lines.find((line) => line.id === row.id);
    if (!analyzed) continue;

    const total = formatQuickCompareAmount(row.totalPrice) || row.totalPrice.trim();
    const quantity = row.quantity.trim();
    if (!total || !quantity) continue;

    const hash = await sha256Hex(new TextEncoder().encode(`quick-compare:${crypto.randomUUID()}`));
    const id = queueId(accountId, hash);
    if (await getQueueItem(id)) continue;

    const draft = emptyDraft(hash, "manual");
    draft.docType = "quote";
    draft.supplierName = row.name.trim() || "ไม่ระบุ";
    draft.statedTotal = total;
    draft.note = "จากเทียบเร็ว";
    const line = newLine();
    line.name = "รายการเทียบเร็ว";
    line.quantity = quantity;
    line.amount = total;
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