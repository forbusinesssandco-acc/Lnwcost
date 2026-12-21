const GOOGLE_API_HOSTS = new Set([
  "sheets.googleapis.com",
  "www.googleapis.com",
  "oauth2.googleapis.com",
  "vision.googleapis.com",
]);

export const GOOGLE_JSON_TIMEOUT_MS = 25_000;
export const GOOGLE_DATA_TIMEOUT_MS = 60_000;
export const GOOGLE_MEDIA_TIMEOUT_MS = 60_000;

export function isGoogleTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
}

export function isGoogleApiUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && GOOGLE_API_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

function timeoutSignal(timeoutMs: number, existing?: AbortSignal | null): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  if (!existing) return timeout;
  return AbortSignal.any([existing, timeout]);
}

/** HTTPS Google API only, with a hard timeout so a hung call cannot sit until the platform kills it. */
export async function fetchGoogle(
  url: string,
  init: RequestInit | undefined,
  timeoutMs: number,
): Promise<Response> {
  if (!isGoogleApiUrl(url)) throw new Error("google_host");
  return fetch(url, {
    ...init,
    signal: timeoutSignal(timeoutMs, init?.signal),
  });
}
