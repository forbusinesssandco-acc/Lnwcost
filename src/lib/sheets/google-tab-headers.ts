import { REQUIRED_TABS } from "@/constants/sheets";

export function headersCover(title: string, headerRow: string[]): boolean {
  const required = REQUIRED_TABS.find((tab) => tab.title === title);
  if (!required) return false;
  const present = new Set(headerRow);
  return required.headers.every((header) => present.has(header));
}
