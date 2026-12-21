import { NextResponse } from "next/server";
import { checkSharedRateLimit } from "@/lib/security/shared-rate-limit";
import { logDone } from "@/lib/security/guard";

const EXTRACT_LIMIT = 8;
const EXTRACT_WINDOW_MS = 60_000;

export async function extractQuotaBlocked(
  requestId: string,
  route: string,
  sessionSub: string,
): Promise<NextResponse | null> {
  const shared = await checkSharedRateLimit(`extract:${sessionSub}`, EXTRACT_LIMIT, EXTRACT_WINDOW_MS);
  if (!shared || shared.ok) return null;
  logDone(requestId, route, 429);
  return NextResponse.json(
    { error: "คำขอถี่เกินไป รอแล้วลองใหม่" },
    { status: 429, headers: { "Retry-After": String(shared.retryAfterSeconds), "X-Request-Id": requestId } },
  );
}
