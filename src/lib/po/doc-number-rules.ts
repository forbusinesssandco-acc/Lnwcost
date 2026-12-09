import { ISSUED_DOC_KINDS, type IssuedDocKind } from "@/constants/sheets";
import { normalizeFlexibleDate } from "@/lib/dates";

export type DocNumberRule = {
  prefix: string;
  formula: string;
  seqPad: number;
  seqReset: "day";
  /** ชื่อผู้ออกเอกสารหลักต่อชนิด — ว่างใช้ค่าจากตั้งค่าบริษัท */
  issuerName?: string;
  /** ลำดับขั้นต่ำต่อวันที่เอกสาร (คีย์ YYYY-MM-DD) */
  seqFloorByDate?: Record<string, number>;
  /** เลขถัดไปครั้งเดียว — ใช้ครั้งแรกที่สร้างเลขของวันนั้น */
  nextSeqOnce?: { date: string; value: number };
  /** หัวรูปแบบเก่าที่นับลำดับ (รองรับ token เดียวกับสูตร) */
  legacyHeads?: string[];
};

export type CompanyDocNumberRules = Record<IssuedDocKind, DocNumberRule>;

/** สูตรรองรับ {TOKEN} และ [TOKEN] คู่กัน — เก็บในชีตแบบใดแบบหนึ่งได้ */
const TOKEN_RE =
  /\{(PREFIX|BEYYYY|BEYY|CEYY|YYYY|YY|MM|DD|SEQ)\}|\[(PREFIX|BEYYYY|BEYY|CEYY|YYYY|YY|MM|DD|SEQ)\]/gi;

const SEQ_IN_FORMULA = /\{SEQ\}|\[SEQ\]/i;
const SEQ_IN_FORMULA_GLOBAL = /\{SEQ\}|\[SEQ\]/gi;

function replaceToken(
  name: string,
  rule: DocNumberRule,
  parts: NonNullable<ReturnType<typeof dateParts>>,
  sequence: number | null,
): string {
  switch (name) {
    case "PREFIX":
      return rule.prefix;
    case "BEYYYY":
      return String(Number(parts.yyyy) + 543);
    case "BEYY":
      return parts.beyy;
    case "CEYY":
    case "YY":
      return parts.yy;
    case "YYYY":
      return parts.yyyy;
    case "MM":
      return parts.mm;
    case "DD":
      return parts.dd;
    case "SEQ": {
      if (sequence == null) return "";
      const pad = Math.max(0, Math.floor(rule.seqPad));
      if (pad === 0) return String(Math.max(0, Math.floor(sequence)));
      return String(Math.max(0, Math.floor(sequence))).padStart(pad, "0");
    }
    default:
      return "";
  }
}

function poIsoDate(isoDate: string): string {
  return normalizeFlexibleDate(isoDate);
}

function dateParts(isoDate: string): { yyyy: string; yy: string; beyy: string; mm: string; dd: string } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(poIsoDate(isoDate));
  if (!match) return null;
  const yyyy = match[1];
  const yy = yyyy.slice(-2);
  const beyy = String((Number(yyyy) + 543) % 100).padStart(2, "0");
  return { yyyy, yy, beyy, mm: match[2], dd: match[3] };
}

function expandTokens(template: string, rule: DocNumberRule, isoDate: string, sequence: number | null): string {
  const parts = dateParts(isoDate);
  if (!parts) return "";
  return template.replace(TOKEN_RE, (_match, braceName: string, bracketName: string) =>
    replaceToken((braceName ?? bracketName).toUpperCase(), rule, parts, sequence),
  );
}

export function defaultDocNumberRule(kind: IssuedDocKind): DocNumberRule {
  if (kind === "po" || kind === "pqt") {
    const rule: DocNumberRule = {
      prefix: kind === "po" ? "PO" : "PQT",
      formula: "[PREFIX][BEYY][MM][DD]-[SEQ]",
      seqPad: 2,
      seqReset: "day",
    };
    if (kind === "pqt") {
      rule.legacyHeads = ["PQT-{CEYY}{MM}{DD}-", "QT{BEYY}{MM}{DD}-"];
    }
    return rule;
  }
  const prefixByKind: Partial<Record<IssuedDocKind, string>> = {
    inv: "IN",
    dn: "DN",
    ivi: "IV",
    bn: "BN",
    rcpt: "RF",
  };
  const prefix = prefixByKind[kind] ?? kind.toUpperCase().slice(0, 4);
  return {
    prefix,
    formula: "[PREFIX]-[YYYY][MM]-[SEQ]",
    seqPad: 2,
    seqReset: "day",
  };
}

export function defaultCompanyDocNumberRules(): CompanyDocNumberRules {
  return Object.fromEntries(
    ISSUED_DOC_KINDS.map((kind) => [kind, defaultDocNumberRule(kind)]),
  ) as CompanyDocNumberRules;
}

export function withDefaultDocNumberRules(rules?: Partial<CompanyDocNumberRules> | null): CompanyDocNumberRules {
  const base = defaultCompanyDocNumberRules();
  if (!rules) return base;
  for (const kind of ISSUED_DOC_KINDS) {
    const partial = rules[kind];
    if (partial) base[kind] = { ...base[kind], ...partial };
  }
  return base;
}

export function validateDocNumberRule(rule: DocNumberRule): string | null {
  const formula = rule.formula.trim();
  if (!formula) return "ใส่สูตรเลขที่";
  if (!SEQ_IN_FORMULA.test(formula)) return "สูตรต้องมี [SEQ]";
  if (rule.prefix.length > 20) return "ตัวย่อยาวเกินไป";
  if (rule.seqPad < 1 || rule.seqPad > 4) return "จำนวนหลักลำดับต้องอยู่ระหว่าง 1–4";
  if ((rule.issuerName ?? "").length > 120) return "ชื่อผู้ออกเอกสารหลักยาวเกินไป";
  return null;
}

export function perKindIssuerName(
  company: { docNumberRules?: Partial<CompanyDocNumberRules> | null },
  kind: IssuedDocKind,
): string {
  return withDefaultDocNumberRules(company.docNumberRules)[kind].issuerName?.trim() ?? "";
}

/** ชื่อผู้ออกเอกสารหลักของชนิดนั้น — ว่างใช้ชื่อหลักในตั้งค่าบริษัท */
export function companyIssuerNameForKind(
  company: { buyerName: string; docNumberRules?: Partial<CompanyDocNumberRules> | null },
  kind: IssuedDocKind,
): string {
  return perKindIssuerName(company, kind) || company.buyerName.trim();
}

/** ชื่อต่อชนิดในรูปแบบเอกสารชนะชื่อหลักและค่า launch เก่า */
export function resolveIssuerNameForDocument(
  company: { buyerName: string; docNumberRules?: Partial<CompanyDocNumberRules> | null },
  kind: IssuedDocKind,
  launchBuyerName?: string,
): string {
  const perKind = perKindIssuerName(company, kind);
  if (perKind) return perKind;
  return launchBuyerName?.trim() || company.buyerName.trim();
}

export function validateCompanyDocNumberRules(rules: CompanyDocNumberRules): string | null {
  for (const kind of ISSUED_DOC_KINDS) {
    const err = validateDocNumberRule(rules[kind]);
    if (err) return `${kind}: ${err}`;
  }
  return null;
}

export function formatDocNumberFromRule(rule: DocNumberRule, isoDate: string, sequence: number): string {
  return expandTokens(rule.formula, rule, isoDate, sequence);
}

export function previewDocNumberFromRule(rule: DocNumberRule, isoDate: string, sequence = 1): string {
  return formatDocNumberFromRule(rule, isoDate, sequence);
}

function sequenceHeadFromRule(rule: DocNumberRule, isoDate: string, pattern: string): string {
  const head = expandTokens(pattern.replace(SEQ_IN_FORMULA_GLOBAL, ""), rule, isoDate, null);
  return head;
}

function headsForRule(rule: DocNumberRule, isoDate: string): string[] {
  const heads = [sequenceHeadFromRule(rule, isoDate, rule.formula)];
  for (const legacy of rule.legacyHeads ?? []) {
    const head = sequenceHeadFromRule(rule, isoDate, legacy);
    if (head && !heads.includes(head)) heads.push(head);
  }
  return heads;
}

function parseSequenceSuffix(number: string, head: string): number | null {
  const trimmed = number.trim();
  if (!head || !trimmed.startsWith(head)) return null;
  const suffix = trimmed.slice(head.length);
  if (!/^\d+$/.test(suffix)) return null;
  return Number(suffix);
}

export function nextDocSequenceFromRule(rule: DocNumberRule, numbers: string[], isoDate: string): number {
  const heads = headsForRule(rule, isoDate);
  let max = 0;
  for (const number of numbers) {
    for (const head of heads) {
      const seq = parseSequenceSuffix(number, head);
      if (seq != null) max = Math.max(max, seq);
    }
  }
  let next = max + 1;
  const floor = rule.seqFloorByDate?.[poIsoDate(isoDate)];
  if (floor != null && Number.isFinite(floor)) next = Math.max(next, Math.floor(floor));
  if (rule.nextSeqOnce?.date === poIsoDate(isoDate)) {
    next = Math.max(next, Math.floor(rule.nextSeqOnce.value));
  }
  return next;
}

/** คืนกฎที่ตัด nextSeqOnce ออกหลังใช้ครั้งเดียว */
export function consumeNextSeqOnceRule(rule: DocNumberRule, isoDate: string): DocNumberRule {
  const date = poIsoDate(isoDate);
  if (!rule.nextSeqOnce || rule.nextSeqOnce.date !== date) return rule;
  const rest = { ...rule };
  delete rest.nextSeqOnce;
  return rest;
}

export function parseCompanyDocNumberRulesJson(raw: string): CompanyDocNumberRules | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as Partial<CompanyDocNumberRules>;
    return withDefaultDocNumberRules(parsed);
  } catch {
    return null;
  }
}

export function serializeCompanyDocNumberRules(rules: CompanyDocNumberRules): string {
  return JSON.stringify(rules);
}

/** แยก token กับตัวคั่นในสูตร (UI) — สอดคล้อง TOKEN_RE */
export const FORMULA_TOKEN_CHUNK_RE =
  /(\[(?:PREFIX|BEYYYY|BEYY|CEYY|YYYY|YY|MM|DD|SEQ)\]|\{(?:PREFIX|BEYYYY|BEYY|CEYY|YYYY|YY|MM|DD|SEQ)\})/gi;

export function formulaTokenSpans(formula: string): { start: number; end: number }[] {
  const re = new RegExp(FORMULA_TOKEN_CHUNK_RE.source, "gi");
  const spans: { start: number; end: number }[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(formula)) !== null) {
    spans.push({ start: match.index, end: match.index + match[0].length });
  }
  return spans;
}

export const DOC_NUMBER_RULE_TOKENS = [
  "[PREFIX]",
  "[BEYY]",
  "[BEYYYY]",
  "[CEYY]",
  "[YYYY]",
  "[YY]",
  "[MM]",
  "[DD]",
  "[SEQ]",
] as const;