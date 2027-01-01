import { sealData, unsealData } from "iron-session";
import { cookies } from "next/headers";
import { oauthReturnPath, type OAuthReturnPath } from "@/lib/security/oauth-return";
import { getUserAccess, isUserBanned, recordActivity } from "@/lib/db/users";
import { isDbConfigured } from "@/lib/db/client";
import { fetchGoogle, GOOGLE_JSON_TIMEOUT_MS } from "@/lib/google-http";
import { oauthCodeChallenge, oauthCodeVerifier } from "@/lib/security/google-auth";

const SESSION_COOKIE = "lnwcost_session";
const ACCOUNTS_COOKIE = "lnwcost_accounts";
const STATE_COOKIE = "lnwcost_oauth_state";

export interface SessionData {
  sub: string;
  email: string;
  name: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  epoch?: number;
}

export interface SavedAccount {
  sub: string;
  email: string;
  name: string;
  refreshToken: string;
}

const ACCOUNT_LIMIT = 8;

function password(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("session_secret");
  return secret;
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

export async function readSession(): Promise<SessionData | null> {
  try {
    const jar = await cookies();
    const raw = jar.get(SESSION_COOKIE)?.value;
    if (!raw) return null;
    return await unsealData<SessionData>(raw, { password: password() });
  } catch {
    return null;
  }
}

export async function currentSessionEpoch(googleSub: string): Promise<number> {
  if (!googleSub || !isDbConfigured()) return 0;
  return (await getUserAccess(googleSub))?.sessionEpoch ?? 0;
}

export function sessionEpochMatches(cookieEpoch: number | undefined, storedEpoch: number): boolean {
  return (cookieEpoch ?? 0) === storedEpoch;
}

export async function writeSession(data: SessionData): Promise<void> {
  const jar = await cookies();
  const epoch = data.epoch ?? (await currentSessionEpoch(data.sub));
  const sealed = await sealData({ ...data, epoch }, { password: password(), ttl: 60 * 60 * 24 * 30 });
  jar.set(SESSION_COOKIE, sealed, cookieOptions(60 * 60 * 24 * 30));
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", cookieOptions(0));
}

export async function readAccounts(): Promise<SavedAccount[]> {
  try {
    const jar = await cookies();
    const raw = jar.get(ACCOUNTS_COOKIE)?.value;
    if (!raw) return [];
    const data = await unsealData<{ accounts: SavedAccount[] }>(raw, { password: password() });
    return Array.isArray(data.accounts) ? data.accounts.filter((account) => account.sub && account.refreshToken) : [];
  } catch {
    return [];
  }
}

export async function writeAccounts(accounts: SavedAccount[]): Promise<void> {
  const jar = await cookies();
  const sealed = await sealData({ accounts }, { password: password(), ttl: 60 * 60 * 24 * 30 });
  jar.set(ACCOUNTS_COOKIE, sealed, cookieOptions(60 * 60 * 24 * 30));
}

export async function rememberSession(data: SessionData): Promise<void> {
  if (!data.refreshToken || !data.sub) return;
  const accounts = await readAccounts();
  const head = accounts[0];
  if (
    head?.sub === data.sub &&
    head.email === data.email &&
    head.name === data.name &&
    head.refreshToken === data.refreshToken
  ) {
    return;
  }
  const next = [
    { sub: data.sub, email: data.email, name: data.name, refreshToken: data.refreshToken },
    ...accounts.filter((account) => account.sub !== data.sub),
  ].slice(0, ACCOUNT_LIMIT);
  await writeAccounts(next);
}

export async function forgetAccount(sub: string): Promise<void> {
  const accounts = await readAccounts();
  await writeAccounts(accounts.filter((account) => account.sub !== sub));
}

export async function beginOAuth(fail: OAuthReturnPath = "/settings"): Promise<{ state: string; challenge: string }> {
  const state = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  const verifier = oauthCodeVerifier();
  const challenge = await oauthCodeChallenge(verifier);
  const jar = await cookies();
  const sealed = await sealData({ state, verifier, fail }, { password: password(), ttl: 60 * 10 });
  jar.set(STATE_COOKIE, sealed, cookieOptions(60 * 10));
  return { state, challenge };
}

export async function readOAuthState(): Promise<{ state: string; verifier: string; fail: OAuthReturnPath } | null> {
  try {
    const jar = await cookies();
    const raw = jar.get(STATE_COOKIE)?.value;
    if (!raw) return null;
    const data = await unsealData<{ state?: string; verifier?: string; fail?: string }>(raw, { password: password() });
    if (!data.state || !data.verifier) return null;
    return { state: data.state, verifier: data.verifier, fail: oauthReturnPath(data.fail) };
  } catch {
    return null;
  }
}

export async function clearOAuthState(): Promise<void> {
  const jar = await cookies();
  jar.set(STATE_COOKIE, "", cookieOptions(0));
}

const refreshInflight = new Map<string, Promise<{ accessToken: string; refreshToken: string; expiresAt: number }>>();

export async function refreshAccessToken(refreshToken: string): Promise<{
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}> {
  const pending = refreshInflight.get(refreshToken);
  if (pending) return pending;
  const run = refreshAccessTokenOnce(refreshToken).finally(() => {
    if (refreshInflight.get(refreshToken) === run) refreshInflight.delete(refreshToken);
  });
  refreshInflight.set(refreshToken, run);
  return run;
}

async function refreshAccessTokenOnce(refreshToken: string): Promise<{
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}> {
  const body = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
  let response: Response;
  try {
    response = await fetchGoogle(
      "https://oauth2.googleapis.com/token",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      },
      GOOGLE_JSON_TIMEOUT_MS,
    );
  } catch {
    throw new Error("refresh_failed");
  }
  if (!response.ok) {
    const json = (await response.json().catch(() => null)) as { error?: string } | null;
    if (json?.error === "invalid_grant") throw new Error("refresh_revoked");
    throw new Error("refresh_failed");
  }
  const json = (await response.json()) as { access_token?: string; expires_in?: number; refresh_token?: string };
  if (!json.access_token || !json.expires_in) throw new Error("refresh_failed");
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? refreshToken,
    expiresAt: Date.now() + json.expires_in * 1000,
  };
}

export async function requireSession(): Promise<SessionData | null> {
  const session = await readSession();
  if (!session) return null;
  if (await isUserBanned(session.sub)) {
    await recordActivity({ googleSub: session.sub, email: session.email, kind: "blocked", route: "session" });
    await clearSession();
    return null;
  }
  if (isDbConfigured() && !sessionEpochMatches(session.epoch, await currentSessionEpoch(session.sub))) {
    await clearSession();
    return null;
  }
  if (session.expiresAt > Date.now() + 60_000 || !session.refreshToken) return session;
  try {
    const refreshed = await refreshAccessToken(session.refreshToken);
    const next = { ...session, ...refreshed };
    await writeSession(next);
    return next;
  } catch (error) {
    if (error instanceof Error && error.message === "refresh_revoked") {
      await clearSession();
      return null;
    }
    return session;
  }
}
