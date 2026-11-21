export const brand = {
  name: process.env.NEXT_PUBLIC_APP_NAME ?? "",
  shortName: process.env.NEXT_PUBLIC_APP_SHORT_NAME ?? "",
  description: process.env.NEXT_PUBLIC_APP_DESCRIPTION ?? "",
  url: process.env.NEXT_PUBLIC_APP_URL ?? "",
};

export function brandUrl(): URL | undefined {
  if (!brand.url) return undefined;
  try {
    return new URL(brand.url);
  } catch {
    return undefined;
  }
}
