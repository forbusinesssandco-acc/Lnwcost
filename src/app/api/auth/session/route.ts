import { NextResponse } from "next/server";
import { guardRequest, logDone } from "@/lib/security/guard";
import { isDbConfigured } from "@/lib/db/client";
import {
  getLegalAcceptance,
  requiredLegalVersion,
} from "@/lib/legal/terms-acceptance.server";
import { getUserByGoogleSub } from "@/lib/db/users";
import { visionConfigured } from "@/lib/ocr/vision-document";
import {
  readAccounts,
  rememberSession,
  requireSession,
} from "@/lib/security/session";

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const session = await requireSession();
  if (session?.refreshToken) await rememberSession(session);
  const accounts = await readAccounts();
  const dbConfigured = isDbConfigured();
  const prefs =
    session && dbConfigured ? await getUserByGoogleSub(session.sub) : null;
  const legal = session ? await getLegalAcceptance(session.sub) : null;
  logDone(guard.requestId, "/api/auth/session", 200);
  return NextResponse.json({
    configured: Boolean(
      process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.SESSION_SECRET,
    ),
    visionConfigured: visionConfigured(),
    dbConfigured,
    user: session
      ? {
          sub: session.sub,
          email: session.email,
          name: session.name,
          spreadsheetId: prefs?.spreadsheetId ?? null,
        }
      : null,
    accounts: accounts.map((account) => ({
      sub: account.sub,
      email: account.email,
      name: account.name,
    })),
    legal: {
      requiredVersion: requiredLegalVersion(),
      acceptedVersion: legal?.version ?? null,
      acceptedAt: legal?.acceptedAt ?? null,
    },
  });
}
