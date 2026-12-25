import { NextResponse } from "next/server";
import { guardRequest, logDone } from "@/lib/security/guard";
import { isDbConfigured } from "@/lib/db/client";
import {
  getLegalAcceptance,
  requiredLegalVersion,
} from "@/lib/legal/terms-acceptance.server";
import { getUserAccess } from "@/lib/db/users";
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
  const dbConfigured = isDbConfigured();
  const [accounts, access, legal] = await Promise.all([
    readAccounts(),
    session && dbConfigured ? getUserAccess(session.sub) : Promise.resolve(null),
    session ? getLegalAcceptance(session.sub) : Promise.resolve(null),
  ]);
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
          spreadsheetId: access?.spreadsheetId ?? null,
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
