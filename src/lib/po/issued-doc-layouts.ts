export const ISSUED_DOC_LAYOUT_IDS = ["classic"] as const;

export type IssuedDocLayoutId = (typeof ISSUED_DOC_LAYOUT_IDS)[number];

export type IssuedDocLayoutTheme = {
  id: IssuedDocLayoutId;
  label: string;
  hint: string;
  margin: number;
  logoHeight: number;
  accent: [number, number, number];
  headerRule: number;
  tableHeaderFill: boolean;
  tableGrid: boolean;
  partyFill: boolean;
};

const THEMES: IssuedDocLayoutTheme[] = [
  {
    id: "classic",
    label: "มาตรฐาน",
    hint: "โลโก้ซ้าย ชื่อเอกสารขวา บล็อกคู่ค้าสองคอลัมน์",
    margin: 40,
    logoHeight: 58,
    accent: [30 / 255, 111 / 255, 217 / 255],
    headerRule: 1.5,
    tableHeaderFill: false,
    tableGrid: false,
    partyFill: false,
  },
];

const THEME_BY_ID = new Map(THEMES.map((theme) => [theme.id, theme]));

/** sunset และรหัสเก่าอื่น ๆ → มาตรฐาน */
const RETIRED_LAYOUT_IDS = new Set(["sunset", "emerald", "formal"]);

export function issuedDocLayoutList(): readonly IssuedDocLayoutTheme[] {
  return THEMES;
}

export function normalizeIssuedDocLayoutId(raw: string | undefined): IssuedDocLayoutId {
  const id = (raw ?? "").trim();
  if (id === "classic") return "classic";
  if (RETIRED_LAYOUT_IDS.has(id)) return "classic";
  return "classic";
}

export function issuedDocLayoutTheme(id: string | undefined): IssuedDocLayoutTheme {
  return THEME_BY_ID.get(normalizeIssuedDocLayoutId(id)) ?? THEMES[0]!;
}

export function issuedDocLayoutLabel(id: string | undefined): string {
  return issuedDocLayoutTheme(id).label;
}