import { NextResponse } from "next/server";
import { createRateLimiter } from "@/lib/security/rate-limit";

const standardLimiter = createRateLimiter(60, 60_000);
const extractLimiter = createRateLimiter(8, 60_000);
const authLimiter = createRateLimiter(20, 60_000);

/** x-real-ip / x-vercel-forwarded-for are set by the platform. X-Forwarded-For can be prepended by the client. */
export function clientKey(request: Request): string {
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const vercel = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercel) return vercel;
  return "local";
}

function vercelDeploymentHost(value: string | undefined): string {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return "";
  try {
    return trimmed.includes("://") ? new URL(trimmed).host : trimmed;
  } catch {
    return "";
  }
}

/** Stable aliases stay assigned after a custom domain; Vercel then omits them from PRODUCTION_URL. */
const PROJECT_VERCEL_ALIASES = ["lnwcost.vercel.app", "lnwcost-forbusinesssandco.vercel.app"];

/** OAuth redirects only to the configured app host, localhost, this Vercel deployment, or this project's vercel.app aliases. */
export function appOrigin(request: Request): string | null {
  const url = new URL(request.url);
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const host = url.host;
  const local = host === "localhost" || host.startsWith("localhost:") || host.startsWith("127.0.0.1");
  const deployment = [
    vercelDeploymentHost(process.env.VERCEL_URL),
    vercelDeploymentHost(process.env.VERCEL_PROJECT_PRODUCTION_URL),
    vercelDeploymentHost(process.env.VERCEL_BRANCH_URL),
    ...PROJECT_VERCEL_ALIASES,
  ].filter(Boolean);
  if (!configured) {
    if (local || deployment.includes(host)) return url.origin;
    return null;
  }
  let allowedHost = "";
  try {
    allowedHost = new URL(configured).host;
  } catch {
    return null;
  }
  if (host === allowedHost || local || deployment.includes(host)) return url.origin;
  return null;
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
        { error: "คำขอถี่เกินไป รอแล้วลองใหม่" },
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
