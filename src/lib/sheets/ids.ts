import { createHash } from "node:crypto";
import { normalizeName } from "@/lib/fuzzy-match";
import { padBranchCode } from "@/lib/party-branch";

export { parseSpreadsheetId } from "@/lib/sheets/spreadsheet-id";

export function supplierIdFromName(name: string): string {
  return partyIdFromNameAndBranch(name, "", "");
}

export function partyIdFromNameAndBranch(name: string, branch: string, branchCode: string): string {
  const key = `${normalizeName(name)}|${normalizeName(branch)}|${padBranchCode(branchCode)}`;
  return createHash("sha256").update(key).digest("hex").slice(0, 16);
}
