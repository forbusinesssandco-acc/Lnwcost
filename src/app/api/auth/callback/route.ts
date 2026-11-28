import { NextResponse } from "next/server";
import { isUserBanned, recordActivity, upsertUserFromOAuth } from "@/lib/db/users";
import { exchangeCode, fetchProfile } from "@/lib/security/google-auth";
import { guardRequest, logDone } from "@/lib/security/guard";
import { clearOAuthState, readOAuthState, rememberSession, writeSession } from "@/lib/security/session";

export async function GET(request: Request) {
  const guard = guardRequest(request, "auth", false);
  if (guard.blocked) return guard.blocked;
  const url = new URL(request.url);
  const origin = url.origin;
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expected = await readOAuthState();
  if (!code || !state || !expected || expected !== state) {
    logDone(guard.requestId, "/api/auth/callback", 302);
    return NextResponse.redirect(new URL("/settings?error=oauth", origin));
  }
  try {
    const tokens = await exchangeCode(code, `${origin}/api/auth/callback`);
    const profile = await fetchProfile(tokens.accessToken);
    await upsertUserFromOAuth({ sub: profile.sub, email: profile.email, name: profile.name });
    if (await isUserBanned(profile.sub)) {
      await recordActivity({ googleSub: profile.sub, email: profile.email, kind: "blocked", route: "/api/auth/callback" });
      logDone(guard.requestId, "/api/auth/callback", 302);
      return NextResponse.redirect(new URL("/settings?error=banned", origin));
    }
    await recordActivity({ googleSub: profile.sub, email: profile.email, kind: "login", route: "/api/auth/callback" });
    await writeSession({
      sub: profile.sub,
      email: profile.email,
      name: profile.name,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: tokens.expiresAt,
    });
    await rememberSession({
      sub: profile.sub,
      email: profile.email,
      name: profile.name,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: tokens.expiresAt,
    });
    await clearOAuthState();
    logDone(guard.requestId, "/api/auth/callback", 302);
    return NextResponse.redirect(new URL("/", origin));
  } catch {
    logDone(guard.requestId, "/api/auth/callback", 302);
    return NextResponse.redirect(new URL("/settings?error=oauth", origin));
  }
}
