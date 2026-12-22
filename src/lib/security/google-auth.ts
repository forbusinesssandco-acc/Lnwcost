import { fetchGoogle, GOOGLE_JSON_TIMEOUT_MS } from "@/lib/google-http";
import { retryDelayMs } from "@/lib/sheets/quota";

export function oauthCodeVerifier(): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
}

export async function oauthCodeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return Buffer.from(digest).toString("base64url");
}

export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/drive.metadata.readonly",
].join(" ");

export async function exchangeCode(
  code: string,
  redirectUri: string,
  verifier: string,
): Promise<{
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
}> {
  const body = new URLSearchParams({
    code,
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
    code_verifier: verifier,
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
    throw new Error("oauth_failed");
  }
  if (!response.ok) {
    await response.text();
    throw new Error("oauth_failed");
  }
  const json = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };
  if (!json.access_token || !json.expires_in) throw new Error("oauth_failed");
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: Date.now() + json.expires_in * 1000,
  };
}

export async function fetchProfile(accessToken: string): Promise<{ sub: string; email: string; name: string }> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    let response: Response;
    try {
      response = await fetchGoogle(
        "https://www.googleapis.com/oauth2/v3/userinfo",
        { headers: { Authorization: `Bearer ${accessToken}` } },
        GOOGLE_JSON_TIMEOUT_MS,
      );
    } catch {
      if (attempt === 3) throw new Error("profile_failed");
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs(attempt, null)));
      continue;
    }
    if (response.ok) {
      const json = (await response.json()) as {
        sub?: string;
        email?: string;
        name?: string;
        email_verified?: boolean;
      };
      if (!json.sub || (json.email && json.email_verified !== true)) throw new Error("profile_failed");
      return { sub: json.sub, email: json.email ?? "", name: json.name ?? "" };
    }
    await response.text();
    if (response.status !== 429 && response.status < 500) throw new Error("profile_failed");
    if (attempt === 3) throw new Error("profile_failed");
    await new Promise((resolve) => setTimeout(resolve, retryDelayMs(attempt, response.headers.get("Retry-After"))));
  }
  throw new Error("profile_failed");
}
