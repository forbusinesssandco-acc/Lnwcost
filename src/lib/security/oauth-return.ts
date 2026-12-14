/** Where a failed Google sign-in returns. Query `from=welcome` or a stored `/welcome` only. */
export type OAuthReturnPath = "/welcome" | "/settings";

export function oauthReturnPath(from: string | null | undefined): OAuthReturnPath {
  if (from === "welcome" || from === "/welcome") return "/welcome";
  return "/settings";
}

export function oauthErrorHref(path: OAuthReturnPath, error: "oauth" | "banned"): string {
  return `${path}?error=${error}`;
}
