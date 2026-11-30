function looksLikeItemCode(code: string): boolean {
  return /^[A-Z0-9][A-Z0-9-]{3,}$/.test(code);
}

function looksLikeProseTitle(title: string): boolean {
  return /[A-Za-zก-๙]{2,}\s+[A-Za-zก-๙]/.test(title);
}

/** เรียงบรรทัดให้ตรงเอกสาร: รหัสก่อนชื่อเมื่อใบแยกบรรทัดแบบอังกฤษ */
export function lineItemDisplayFromParts(
  name: string,
  sku = "",
  spec = "",
): { primary: string; secondary: string } {
  const title = name.trim();
  const code = sku.trim();
  const detail = spec.trim();
  const embedded = code && (title.includes(code) || title.includes(`(${code})`));
  const codeFirst = code && !embedded && looksLikeItemCode(code) && looksLikeProseTitle(title);
  if (codeFirst) {
    const lower = [title, detail].filter((line) => line && line !== code).join("\n");
    return { primary: code, secondary: lower };
  }
  const secondary = [code, detail].filter((line) => line && line !== title && !title.includes(line)).join("\n");
  return { primary: title || code || "—", secondary };
}

/** ข้อความรายการใน PO — แต่ละชั้นจากเอกสารคั่นด้วย newline */
export function purchaseLineDescription(name: string, sku: string, spec: string): string {
  const { primary, secondary } = lineItemDisplayFromParts(name, sku, spec);
  if (!secondary) return primary;
  return `${primary}\n${secondary}`;
}