function looksLikeItemCode(code: string): boolean {
  return /^[A-Z0-9][A-Z0-9-]{3,}$/.test(code);
}

function looksLikeProseTitle(title: string): boolean {
  return /[A-Za-zก-๙]{2,}\s+[A-Za-zก-๙]/.test(title);
}

function dedupeLines(...parts: string[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const line = part.trim();
    if (!line) continue;
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(line);
  }
  return out.join("\n");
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
  if (detail && code && detail.toLowerCase() === title.toLowerCase()) {
    const primary = embedded ? title : `${title} (${code})`;
    return { primary, secondary: detail };
  }
  const codeFirst = code && !embedded && looksLikeItemCode(code) && looksLikeProseTitle(title);
  if (codeFirst) {
    const lower = dedupeLines(...[title, detail].filter((line) => line && line !== code));
    return { primary: code, secondary: lower };
  }
  const secondary = dedupeLines(...[code, detail].filter((line) => line && line !== title && !title.includes(line)));
  return { primary: title || code || "—", secondary };
}

/** ข้อความรายการใน PO — แต่ละชั้นจากเอกสารคั่นด้วย newline */
export function purchaseLineDescription(name: string, sku: string, spec: string): string {
  const { primary, secondary } = lineItemDisplayFromParts(name, sku, spec);
  return mergePoLineDescription(primary, secondary);
}

export function mergePoLineDescription(name: string, detail = ""): string {
  const primary = name.trim();
  const secondary = detail.trim();
  if (!secondary) return primary;
  if (!primary) return secondary;
  if (primary.toLowerCase() === secondary.toLowerCase()) return primary;
  return `${primary}\n${secondary}`;
}

/** แยกชื่อกับบรรทัดรายละเอียดที่รวมใน description เดิม */
export function splitPoLineDescription(description: string): { primary: string; secondary: string } {
  const parts = description
    .split(/\r?\n/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return { primary: parts[0]!, secondary: parts.slice(1).join("\n") };
  }
  return { primary: description.trim(), secondary: "" };
}