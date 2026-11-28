export const brand = {
  name: process.env.NEXT_PUBLIC_APP_NAME ?? "",
  shortName: process.env.NEXT_PUBLIC_APP_SHORT_NAME ?? "",
  description: process.env.NEXT_PUBLIC_APP_DESCRIPTION ?? "",
  url: process.env.NEXT_PUBLIC_APP_URL ?? "",
};

/** PWA splash / browser chrome — keep in sync with `manifest.ts` and root `viewport`. */
export const pwa = {
  themeColor: "#F5F6F8",
  backgroundColor: "#F5F6F8",
} as const;

export function brandUrl(): URL | undefined {
  if (!brand.url) return undefined;
  try {
    return new URL(brand.url);
  } catch {
    return undefined;
  }
}
