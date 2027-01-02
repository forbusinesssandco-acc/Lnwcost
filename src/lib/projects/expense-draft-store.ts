/** ร่างแถวค่าใช้จ่าย Project — localStorage เท่านั้น (ยังไม่ลงชีต) */

export type ProjectExpenseDraftEntry = {
  name: string;
  quantity: string;
  unitExVat: string;
  discount: string;
  purchaseDate: string;
  supplier: string;
  note: string;
  /** ค่าที่แอปเติมให้ตอนเลือกรายการ — ใช้ตัดสินว่าล้างได้เมื่อผู้ใช้ลบชื่อรายการ */
  autoFilled?: { unitExVat?: string; supplier?: string };
};

/** เลือกรายการจากแค็ตตาล็อก: ใช้ราคาของรายการ และเติมซัพพลายเออร์เมื่อช่องว่าง */
export function applyCatalogItemPick(
  draft: ProjectExpenseDraftEntry,
  item: { name: string; unitPrice: string; supplierName: string },
): ProjectExpenseDraftEntry {
  const supplier = draft.supplier.trim() ? undefined : item.supplierName.trim() || undefined;
  return {
    ...draft,
    name: item.name,
    unitExVat: item.unitPrice || draft.unitExVat,
    supplier: supplier ?? draft.supplier,
    autoFilled: { unitExVat: item.unitPrice || undefined, supplier },
  };
}

/** พิมพ์ช่องรายการ: ลบจนว่าง = ล้างเฉพาะช่องที่ยังเป็นค่าที่แอปเติม; ช่องที่ผู้ใช้กรอกหรือแก้เองคงไว้ */
export function applyItemNameInput(draft: ProjectExpenseDraftEntry, name: string): ProjectExpenseDraftEntry {
  const auto = draft.autoFilled;
  if (name.trim() || !auto) return { ...draft, name };
  return {
    ...draft,
    name,
    unitExVat: auto.unitExVat !== undefined && draft.unitExVat === auto.unitExVat ? "" : draft.unitExVat,
    supplier: auto.supplier !== undefined && draft.supplier === auto.supplier ? "" : draft.supplier,
    autoFilled: undefined,
  };
}

export type ProjectExpenseDraftSlot = {
  verifyBeforeRetry?: boolean;
  draft: ProjectExpenseDraftEntry;
  markupPct: number;
};

export type ProjectExpenseDraftSnapshot = {
  version: 1;
  slots: ProjectExpenseDraftSlot[];
};

export type ProjectExpenseAutosaveStatus =
  | { kind: "idle" }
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

export function renameProjectExpenseStorage(
  accountId: string,
  spreadsheetId: string,
  title: string,
  nextTitle: string,
): void {
  if (typeof window === "undefined") return;
  const from = title.trim();
  const to = nextTitle.trim();
  if (!from || !to || from === to) return;
  try {
    for (const prefix of [STORAGE_PREFIX, BATCH_PREFIX]) {
      const oldKey = projectExpenseDraftStorageKey(accountId, spreadsheetId, from).replace(STORAGE_PREFIX, prefix);
      const newKey = projectExpenseDraftStorageKey(accountId, spreadsheetId, to).replace(STORAGE_PREFIX, prefix);
      const raw = localStorage.getItem(oldKey);
      if (raw == null) continue;
      if (localStorage.getItem(newKey) == null) localStorage.setItem(newKey, raw);
      localStorage.removeItem(oldKey);
    }
  } catch {
    /* ร่างเก่ายังอยู่ที่ชื่อเดิม */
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
/** แถวของชุดที่บันทึกล่าสุด — จำไว้ในเบราว์เซอร์เพื่อยกเลิกการบันทึกได้หลังโหลดหน้าใหม่ */
export type ProjectExpenseSavedBatchRow = { sheetRow: number; signature: string };

const BATCH_PREFIX = "lnwcost:project-expense-batch:";

/** เนื้อหาแถว ไม่รวมลำดับ (ลำดับถูกรันใหม่เมื่อลบแถวอื่น) */
export function expenseRowSignature(values: string[]): string {
  return values.slice(1).join("\u001f");
}

/** ทุกแถวของชุดยังอยู่ที่เดิมและเนื้อหาเดิม — ไม่ตรงห้ามลบ เพราะเลขแถวอาจชี้รายการอื่นแล้ว */
export function savedBatchMatches(
  batch: ProjectExpenseSavedBatchRow[],
  expenses: { sheetRow: number; values: string[] }[],
): boolean {
  return (
    batch.length > 0 &&
    batch.every((row) => {
      const current = expenses.find((expense) => expense.sheetRow === row.sheetRow);
      return current !== undefined && expenseRowSignature(current.values) === row.signature;
    })
  );
}

export function readSavedExpenseBatch(
  accountId: string,
  spreadsheetId: string,
  title: string,
  expenses: { sheetRow: number; values: string[] }[],
): ProjectExpenseSavedBatchRow[] {
  if (typeof window === "undefined") return [];
  try {
    const key = projectExpenseDraftStorageKey(accountId, spreadsheetId, title).replace(STORAGE_PREFIX, BATCH_PREFIX);
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    const batch = parsed.filter(
      (row): row is ProjectExpenseSavedBatchRow =>
        !!row && typeof row.sheetRow === "number" && typeof row.signature === "string",
    );
    return batch.length === parsed.length && savedBatchMatches(batch, expenses) ? batch : [];
  } catch {
    return [];
  }
}

/** ชุดว่าง = ลบที่จำไว้ */
export function writeSavedExpenseBatch(
  accountId: string,
  spreadsheetId: string,
  title: string,
  batch: ProjectExpenseSavedBatchRow[],
): void {
  if (typeof window === "undefined") return;
  try {
    const key = projectExpenseDraftStorageKey(accountId, spreadsheetId, title).replace(STORAGE_PREFIX, BATCH_PREFIX);
    if (batch.length === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(batch));
  } catch {
    /* จำไม่ได้ = ยกเลิกได้เฉพาะรอบนี้ */
  }
}