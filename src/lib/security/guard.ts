import { NextResponse } from "next/server";
import { createRateLimiter } from "@/lib/security/rate-limit";

const standardLimiter = createRateLimiter(60, 60_000);
const extractLimiter = createRateLimiter(8, 60_000);
const authLimiter = createRateLimiter(20, 60_000);

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "local";
}

export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function guardRequest(request: Request, kind: "standard" | "extract" | "auth", mutate: boolean) {
  const requestId = crypto.randomUUID();
  const route = new URL(request.url).pathname;
  const limiter = kind === "extract" ? extractLimiter : kind === "auth" ? authLimiter : standardLimiter;
  const result = limiter.check(`${kind}:${clientKey(request)}`);
  if (!result.ok) {
    console.log(JSON.stringify({ requestId, route, status: 429 }));
    return {
      requestId,
      blocked: NextResponse.json(
        { error: "คำขอถี่เกินไป โปรดรอสักครู่แล้วลองใหม่" },
        { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds), "X-Request-Id": requestId } },
      ),
    };
  }
  if (mutate && !sameOrigin(request)) {
    console.log(JSON.stringify({ requestId, route, status: 403 }));
    return {
      requestId,
      blocked: NextResponse.json(
        { error: "คำขอถูกปฏิเสธ" },
        { status: 403, headers: { "X-Request-Id": requestId } },
      ),
    };
  }
  return { requestId, blocked: null as NextResponse | null };
}

export function logDone(requestId: string, route: string, status: number) {
  console.log(JSON.stringify({ requestId, route, status }));
}
