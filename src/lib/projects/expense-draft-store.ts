/** ร่างแถวค่าใช้จ่าย Project — localStorage เท่านั้น (ยังไม่ลงชีต) */

export type ProjectExpenseDraftEntry = {
  name: string;
  quantity: string;
  unitExVat: string;
  discount: string;
  purchaseDate: string;
  supplier: string;
  note: string;
};

export type ProjectExpenseDraftSlot = {
  draft: ProjectExpenseDraftEntry;
  markupPct: number;
};

export type ProjectExpenseDraftSnapshot = {
  version: 1;
  slots: ProjectExpenseDraftSlot[];
};

export type ProjectExpenseAutosaveStatus =
  | { kind: "idle" }
  | { kind: "saved"; at: number }
  | { kind: "error"; message: string; at: number };

const STORAGE_PREFIX = "lnwcost:project-expense-draft:";

export function projectExpenseDraftStorageKey(
  accountId: string,
  spreadsheetId: string,
  title: string,
): string {
  const account = accountId.trim() || "local";
  const sheet = spreadsheetId.trim();
  const tab = title.trim();
  return `${STORAGE_PREFIX}${account}:${sheet}:${tab}`;
}

function isDraftEntry(value: unknown): value is ProjectExpenseDraftEntry {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.name === "string" &&
    typeof row.quantity === "string" &&
    typeof row.unitExVat === "string" &&
    typeof row.discount === "string" &&
    typeof row.purchaseDate === "string" &&
    typeof row.supplier === "string" &&
    typeof row.note === "string"
  );
}

function isSnapshot(value: unknown): value is ProjectExpenseDraftSnapshot {
  if (!value || typeof value !== "object") return false;
  const snap = value as Record<string, unknown>;
  if (snap.version !== 1 || !Array.isArray(snap.slots)) return false;
  return snap.slots.every((slot) => {
    if (!slot || typeof slot !== "object") return false;
    const entry = slot as Record<string, unknown>;
    return isDraftEntry(entry.draft) && typeof entry.markupPct === "number";
  });
}

export function readProjectExpenseDraft(
  accountId: string,
  spreadsheetId: string,
  title: string,
): ProjectExpenseDraftSnapshot | null {
  if (typeof window === "undefined" || !spreadsheetId.trim() || !title.trim()) return null;
  try {
    const raw = localStorage.getItem(projectExpenseDraftStorageKey(accountId, spreadsheetId, title));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isSnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** คืนข้อความผิดพลาดเมื่อเขียนไม่ได้ */
export function writeProjectExpenseDraft(
  accountId: string,
  spreadsheetId: string,
  title: string,
  snapshot: ProjectExpenseDraftSnapshot,
): string | null {
  if (typeof window === "undefined" || !spreadsheetId.trim() || !title.trim()) {
    return "ยังไม่ได้เชื่อมชีต";
  }
  try {
    localStorage.setItem(
      projectExpenseDraftStorageKey(accountId, spreadsheetId, title),
      JSON.stringify(snapshot),
    );
    return null;
  } catch {
    return "บันทึกชั่วคราวในเบราว์เซอร์ไม่สำเร็จ ตรวจพื้นที่จัดเก็บแล้วลองใหม่";
  }
}

export function clearProjectExpenseDraft(
  accountId: string,
  spreadsheetId: string,
  title: string,
): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(projectExpenseDraftStorageKey(accountId, spreadsheetId, title));
  } catch {
    /* ignore */
  }
}

export function buildDraftSnapshot(slots: ProjectExpenseDraftSlot[]): ProjectExpenseDraftSnapshot {
  return { version: 1, slots };
}

function parseDraftQty(quantity: string): number {
  const n = Number(quantity.replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : 0;
}

/** ครบสำหรับพรีวิว/บันทึกชั่วคราว — ไม่รวมหมายเหตุ ส่วนลด %บวกเพิ่ม */
export function isProjectExpenseDraftComplete(draft: ProjectExpenseDraftEntry): boolean {
  return Boolean(
    draft.name.trim() &&
      draft.unitExVat.trim() &&
      draft.supplier.trim() &&
      draft.purchaseDate.trim() &&
      parseDraftQty(draft.quantity) > 0,
  );
}

/** มีการกรอกช่องที่จำเป็น (ยังไม่ครบได้) */
export function isProjectExpenseDraftStarted(draft: ProjectExpenseDraftEntry): boolean {
  return Boolean(
    draft.name.trim() ||
      draft.unitExVat.trim() ||
      draft.supplier.trim() ||
      draft.purchaseDate.trim() ||
      parseDraftQty(draft.quantity) !== 1,
  );
}