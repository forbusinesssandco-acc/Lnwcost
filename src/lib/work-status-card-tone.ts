export const WORK_STATUS_CARD_TONES = [
  "neutral",
  "positive",
  "warn",
  "danger",
  "mint",
  "peach",
  "lilac",
  "rose",
] as const;

export type WorkStatusCardTone = (typeof WORK_STATUS_CARD_TONES)[number];

export const WORK_STATUS_CARD_TONE_LABELS: Record<WorkStatusCardTone, string> = {
  neutral: "เทา",
  positive: "เขียว",
  warn: "เหลือง",
  danger: "แดง",
  mint: "ฟ้าอ่อน",
  peach: "พีช",
  lilac: "ม่วงอ่อน",
  rose: "ชมพู",
};

export function normalizeWorkStatusCardTone(value: string | undefined): WorkStatusCardTone {
  if (value && (WORK_STATUS_CARD_TONES as readonly string[]).includes(value)) {
    return value as WorkStatusCardTone;
  }
  return "neutral";
}