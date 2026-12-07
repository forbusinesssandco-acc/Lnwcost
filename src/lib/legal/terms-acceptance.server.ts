import "server-only";
import { sealData, unsealData } from "iron-session";
import { cookies } from "next/headers";
import { CURRENT_LEGAL_VERSION } from "@/constants/legal";
import { isDbConfigured } from "@/lib/db/client";
import { getUserTermsAcceptance, setUserTermsAcceptance } from "@/lib/db/users";
import { isCurrentLegalVersion } from "@/lib/legal/terms-acceptance-shared";

const LEGAL_COOKIE = "lnwcost_legal";

type LegalCookieStore = {
  bySub: Record<string, { version: string; acceptedAt: string }>;
};

function sessionPassword(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("session_secret");
  return secret;
}

export const LEGAL_COOKIE_NAME = LEGAL_COOKIE;
export const LEGAL_COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 400;

export function legalCookieOptions(maxAge = LEGAL_COOKIE_MAX_AGE_SEC) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

async function readLegalCookie(): Promise<LegalCookieStore> {
  try {
    const jar = await cookies();
    const raw = jar.get(LEGAL_COOKIE)?.value;
    if (!raw) return { bySub: {} };
    const data = await unsealData<LegalCookieStore>(raw, { password: sessionPassword() });
    return data?.bySub && typeof data.bySub === "object" ? data : { bySub: {} };
  } catch {
    return { bySub: {} };
  }
}

/** Returns sealed cookie value — set on the Route Handler response (avoid mutating frozen unseal payloads). */
export async function sealLegalAcceptanceCookie(
  sub: string,
  version: string,
  acceptedAt: string,
): Promise<string> {
  const existing = await readLegalCookie();
  const store: LegalCookieStore = {
    bySub: { ...existing.bySub, [sub]: { version, acceptedAt } },
  };
  return sealData(store, {
    password: sessionPassword(),
    ttl: LEGAL_COOKIE_MAX_AGE_SEC,
  });
}

async function writeLegalCookie(sub: string, version: string, acceptedAt: string): Promise<void> {
  const jar = await cookies();
  const sealed = await sealLegalAcceptanceCookie(sub, version, acceptedAt);
  jar.set(LEGAL_COOKIE, sealed, legalCookieOptions());
}

export { isCurrentLegalVersion, legalGateRequired, requiredLegalVersion } from "@/lib/legal/terms-acceptance-shared";

export async function getLegalAcceptance(
  googleSub: string,
): Promise<{ version: string; acceptedAt: string } | null> {
  if (isDbConfigured()) {
    const fromDb = await getUserTermsAcceptance(googleSub);
    if (fromDb) return fromDb;
  }
  const store = await readLegalCookie();
  return store.bySub[googleSub] ?? null;
}

export type LegalAcceptanceResult = {
  version: string;
  acceptedAt: string;
  sealedCookie: string;
};

export async function acceptLegalTerms(profile: {
  sub: string;
  email: string;
  name: string;
  version: string;
}): Promise<LegalAcceptanceResult> {
  if (profile.version !== CURRENT_LEGAL_VERSION) {
    throw new Error("legal_version_mismatch");
  }
  const acceptedAt = new Date().toISOString();
  let sealedCookie = await sealLegalAcceptanceCookie(profile.sub, profile.version, acceptedAt);

  if (isDbConfigured()) {
    try {
      const saved = await setUserTermsAcceptance(
        { sub: profile.sub, email: profile.email, name: profile.name },
        profile.version,
        acceptedAt,
      );
      if (saved) {
        sealedCookie = await sealLegalAcceptanceCookie(profile.sub, saved.version, saved.acceptedAt);
        try {
          await writeLegalCookie(profile.sub, saved.version, saved.acceptedAt);
        } catch {
          // Route handler may set the same sealed value on NextResponse.
        }
        return { version: saved.version, acceptedAt: saved.acceptedAt, sealedCookie };
      }
    } catch (error) {
      console.error(
        JSON.stringify({
          legal: "db_accept_failed",
          sub: profile.sub,
          message: error instanceof Error ? error.message : String(error),
        }),
      );
    }
  }

  try {
    await writeLegalCookie(profile.sub, profile.version, acceptedAt);
  } catch {
    // Route handler sets cookie via sealedCookie.
  }

  return { version: profile.version, acceptedAt, sealedCookie };
}

export async function hasAcceptedCurrentLegal(googleSub: string): Promise<boolean> {
  const row = await getLegalAcceptance(googleSub);
  return isCurrentLegalVersion(row?.version);
}