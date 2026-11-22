/** Optional real-world pilot label for onboarding copy (not app branding). */
export const pilot = {
  name: process.env.NEXT_PUBLIC_PILOT_NAME?.trim() ?? "",
  url: process.env.NEXT_PUBLIC_PILOT_URL?.trim() ?? "",
};

export function pilotActive(): boolean {
  return Boolean(pilot.name || pilot.url);
}