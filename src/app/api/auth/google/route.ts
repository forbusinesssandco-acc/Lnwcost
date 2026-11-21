import { NextResponse } from "next/server";
import { GOOGLE_SCOPES } from "@/lib/security/google-auth";
import { guardRequest, logDone } from "@/lib/security/guard";
import { beginOAuth } from "@/lib/security/session";

export async function GET(request: Request) {
  const guard = guardRequest(request, "auth", false);
  if (guard.blocked) return guard.blocked;
  const origin = new URL(request.url).origin;
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET || !process.env.SESSION_SECRET) {
    logDone(guard.requestId, "/api/auth/google", 503);
    return NextResponse.redirect(new URL("/settings?error=oauth", origin));
  }
  try {
    const state = await beginOAuth();
    const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    auth.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID);
    auth.searchParams.set("redirect_uri", `${origin}/api/auth/callback`);
    auth.searchParams.set("response_type", "code");
    auth.searchParams.set("scope", GOOGLE_SCOPES);
    auth.searchParams.set("state", state);
    auth.searchParams.set("access_type", "offline");
    auth.searchParams.set("prompt", "consent select_account");
    auth.searchParams.set("include_granted_scopes", "true");
    logDone(guard.requestId, "/api/auth/google", 302);
    return NextResponse.redirect(auth);
  } catch {
    logDone(guard.requestId, "/api/auth/google", 503);
    return NextResponse.redirect(new URL("/settings?error=oauth", origin));
  }
}
