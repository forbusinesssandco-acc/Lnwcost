export const HQ_BRANCH = "สำนักงานใหญ่";
export const HQ_BRANCH_CODE = "00000";

export type PartyBranchFields = {
  branch: string;
  branchCode: string;
};

/** รวมค่าคอลัมน์ branch_name เก่าเข้า branch ก่อนลบคอลัมน์ */
export function foldBranchNameIntoBranch(branch: string, branchName: string): string {
  const status = branch.trim();
  const name = branchName.trim();
  if (!name) return status;
  if (!status) return name;
  if (status.includes(name)) return status;
  return `${status} ${name}`.trim();
}

export function padBranchCode(raw: string | undefined): string {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.slice(-5).padStart(5, "0");
}

/** Keep 5-digit codes; HQ with a blank code stores 00000. */
export function storedBranchCode(branch: string | undefined, code: string | undefined): string {
  const padded = padBranchCode(code);
  if (padded) return padded;
  return (branch ?? "").trim() === HQ_BRANCH ? HQ_BRANCH_CODE : "";
}

/** ค่าแสดงในฟอร์ม — สำนักงานใหญ่ที่ไม่มีรหัสจะได้ 00000 */
export function branchFieldsForForm(branch: string, branchCode: string): PartyBranchFields {
  const trimmed = branch.trim();
  const code = storedBranchCode(trimmed, branchCode.trim());
  return { branch: trimmed, branchCode: code };
}

export function formatBranchDisplay(fields: Partial<PartyBranchFields> | undefined): string {
  const branch = (fields?.branch ?? "").trim();
  const code = padBranchCode(fields?.branchCode);
  if (!branch && !code) return "";
  if (branch === HQ_BRANCH || code === HQ_BRANCH_CODE) return HQ_BRANCH;
  return branch || (code ? `สาขาที่ ${code}` : "");
}

/** ว่างได้ — เตือนเมื่อมีข้อความแต่ไม่ใช่สำนักงานใหญ่หรือสาขาที่ตามด้วยเลข */
export function branchFormatWarning(branch: string): string {
  const value = branch.trim();
  if (!value) return "";
  if (value === HQ_BRANCH) return "";
  if (/^สาขาที่\s*\d{1,5}$/.test(value)) return "";
  if (value === "สำนักงาน") return "ใช้คำว่า สำนักงานใหญ่ หรือ สาขาที่ ตามด้วยเลขสาขา";
  return "ใช้คำว่า สำนักงานใหญ่ หรือ สาขาที่ ตามด้วยเลขสาขา";
}

export function parseBranchFromText(text: string): PartyBranchFields & { extra: string } {
  const source = text.replace(/\s+/g, " ").trim();
  const extraParts: string[] = [];
  let branch = "";
  let branchCode = "";

  const hq = /สำนักงานใหญ่/.test(source);
  const numbered = source.match(/สาขาที่\s*(\d{1,5})(?:\s+([^\d\n,]{2,40}))?/);
  if (numbered) {
    branchCode = padBranchCode(numbered[1] ?? "");
    branch = `สาขาที่ ${branchCode}`;
    const tail = (numbered[2] ?? "").trim();
    if (tail) branch = foldBranchNameIntoBranch(branch, tail);
    if (hq) extraParts.push(HQ_BRANCH);
  } else if (hq) {
    branch = HQ_BRANCH;
    branchCode = HQ_BRANCH_CODE;
  }

  const hqAddr = source.match(/สำนักงานใหญ่\s+([^\n]+?\d{5})/);
  const branchAddr = source.match(/สาขาที่\s*\d{1,5}\s+[^\n]+?\d{5}/);
  if (hq && numbered && hqAddr) extraParts.push(hqAddr[0]);
  if (numbered && hqAddr && !branchAddr) extraParts.push(hqAddr[0]);

  return {
    branch,
    branchCode,
    extra: [...new Set(extraParts)].join(" · "),
  };
}
