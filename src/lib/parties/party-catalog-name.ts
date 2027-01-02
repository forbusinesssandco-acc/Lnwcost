import { normalizeThaiPartyOcr } from "@/lib/parse/document-facts";
import { parseBranchFromText, type PartyBranchFields } from "@/lib/party-branch";

/** ชื่อจากชีต/OCR — ตัดสระค้างหน้าบริษัท สาขาในวงเล็บ และเลขภาษีที่เกาะท้ายชื่อ */
export function splitCatalogPartyNameAndBranch(raw: string): PartyBranchFields & { name: string } {
  const empty = { name: "", branch: "", branchCode: "" };
  const trimmed = raw.trim();
  if (!trimmed) return empty;
  let text = normalizeThaiPartyOcr(trimmed).replace(/\s+/g, " ");
  text = text.replace(/^\s*า\s+(?=บริษัท|ห้าง|หจก)/u, "");
  text = text.replace(/\s*เลขประจำ[^\n|]{0,120}$/iu, "").trim();
  const parsed = parseBranchFromText(text);
  let name = text
    .replace(/\s*\(\s*สำนักงานใหญ่\s*\)\s*/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  name = name
    .replace(/\s*\(([^)]{1,48})\)\s*/gu, (full, inner) => (parseBranchFromText(inner).branch ? " " : full))
    .replace(/\s+/g, " ")
    .trim();
  return {
    name,
    branch: parsed.branch,
    branchCode: parsed.branchCode,
  };
}