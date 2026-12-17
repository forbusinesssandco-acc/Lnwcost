import { DRIVE_V3, googleFetch } from "@/lib/sheets/google-sheets-client";

/** Drive appProperties on the main workbook. Bump the value when reconcile steps change. */
export const RECONCILE_MARK_KEY = "lnwcostReconcile";
export const RECONCILE_MARK_VALUE = "1";

export function reconcileMarkIsCurrent(props: Record<string, string> | undefined): boolean {
  return props?.[RECONCILE_MARK_KEY] === RECONCILE_MARK_VALUE;
}

export async function readReconcileMark(token: string, spreadsheetId: string): Promise<boolean> {
  const meta = await googleFetch<{ appProperties?: Record<string, string> }>(
    token,
    `${DRIVE_V3}/${encodeURIComponent(spreadsheetId)}?fields=appProperties`,
  );
  return reconcileMarkIsCurrent(meta.appProperties);
}

export async function writeReconcileMark(token: string, spreadsheetId: string): Promise<void> {
  await googleFetch(token, `${DRIVE_V3}/${encodeURIComponent(spreadsheetId)}`, {
    method: "PATCH",
    body: JSON.stringify({ appProperties: { [RECONCILE_MARK_KEY]: RECONCILE_MARK_VALUE } }),
  });
}
