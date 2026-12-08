import { deleteQueueItem, listQueue, putQueueItem, queueId } from "@/lib/offline/db";

/** ย้ายคิว `__local__` เข้าบัญชีที่ล็อกอิน — ลบแถวท้องถิ่นเสมอ แม้บัญชีมี hash ซ้ำอยู่แล้ว */
export async function mergeLocalQueueIntoAccount(accountSub: string): Promise<void> {
  const local = await listQueue("__local__");
  if (local.length === 0) return;

  const own = await listQueue(accountSub);
  const ownIds = new Set(own.map((row) => row.id));
  const now = new Date().toISOString();

  for (const item of local) {
    const nextId = queueId(accountSub, item.hash);
    if (!ownIds.has(nextId)) {
      await putQueueItem({ ...item, id: nextId, accountId: accountSub, updatedAt: now });
      ownIds.add(nextId);
    }
    await deleteQueueItem(item.id);
  }
}