/** สแนปช็อตแผง workspace หน้าหลัก — welcome พรีวิวอ่านค่าเดียวกับ HomeScreen */
export type HomeWorkspaceLiveSnapshot = {
  revision: number;
  accountId: string;
  stackCount: number;
  importJobCount: number;
  uploadMessage: string;
  quickCompareOpen: boolean;
};

export const HOME_WORKSPACE_LIVE_EMPTY: HomeWorkspaceLiveSnapshot = {
  revision: 0,
  accountId: "__local__",
  stackCount: 0,
  importJobCount: 0,
  uploadMessage: "",
  quickCompareOpen: false,
};

const empty = HOME_WORKSPACE_LIVE_EMPTY;

let snapshot: HomeWorkspaceLiveSnapshot = { ...empty };
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function getHomeWorkspaceLiveSnapshot(): HomeWorkspaceLiveSnapshot {
  return snapshot;
}

export function subscribeHomeWorkspaceLive(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function publishHomeWorkspaceLive(next: Partial<Omit<HomeWorkspaceLiveSnapshot, "revision">>): void {
  snapshot = { ...snapshot, ...next, revision: snapshot.revision + 1 };
  emit();
}

export function resetHomeWorkspaceLive(): void {
  snapshot = { ...empty };
  emit();
}