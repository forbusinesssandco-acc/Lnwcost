import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import {
  isUserBanned,
  recordActivity,
  upsertUserFromOAuth,
} from "@/lib/db/users";
import { exchangeCode, fetchProfile } from "@/lib/security/google-auth";
import { appOrigin, guardRequest, logDone } from "@/lib/security/guard";
import { oauthErrorHref, oauthReturnPath } from "@/lib/security/oauth-return";
import {
  LOGIN_REVEAL_COOKIE,
  LOGIN_REVEAL_COOKIE_MAX_AGE,
} from "@/lib/login-reveal-pending";
import {
  clearOAuthState,
  readOAuthState,
  rememberSession,
  writeSession,
} from "@/lib/security/session";

function sameSecret(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  const guard = guardRequest(request, "auth", false);
  if (guard.blocked) return guard.blocked;
  const origin = appOrigin(request);
  if (!origin) {
    logDone(guard.requestId, "/api/auth/callback", 400);
    return NextResponse.json({ error: "คำขอถูกปฏิเสธ" }, { status: 400 });
  }
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const pending = await readOAuthState();
  await clearOAuthState();
  const fail = oauthReturnPath(pending?.fail);
  if (!code || !state || !pending || !sameSecret(pending.state, state)) {
    logDone(guard.requestId, "/api/auth/callback", 302);
    return NextResponse.redirect(new URL(oauthErrorHref(fail, "oauth"), origin));
  }
  try {
    const tokens = await exchangeCode(
      code,
      `${origin}/api/auth/callback`,
      pending.verifier,
    );
    const profile = await fetchProfile(tokens.accessToken);
    await upsertUserFromOAuth({
      sub: profile.sub,
      email: profile.email,
      name: profile.name,
    });
    if (await isUserBanned(profile.sub)) {
      await recordActivity({
        googleSub: profile.sub,
        email: profile.email,
        kind: "blocked",
        route: "/api/auth/callback",
      });
      logDone(guard.requestId, "/api/auth/callback", 302);
      return NextResponse.redirect(new URL(oauthErrorHref(fail, "banned"), origin));
    }
    await recordActivity({
      googleSub: profile.sub,
      email: profile.email,
      kind: "login",
      route: "/api/auth/callback",
    });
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
    logDone(guard.requestId, "/api/auth/callback", 302);
    const redirect = NextResponse.redirect(new URL("/", origin));
    redirect.cookies.set(LOGIN_REVEAL_COOKIE, "1", {
      path: "/",
      maxAge: LOGIN_REVEAL_COOKIE_MAX_AGE,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      httpOnly: false,
    });
    return redirect;
  } catch {
    logDone(guard.requestId, "/api/auth/callback", 302);
    return NextResponse.redirect(new URL(oauthErrorHref(fail, "oauth"), origin));
  }
}
