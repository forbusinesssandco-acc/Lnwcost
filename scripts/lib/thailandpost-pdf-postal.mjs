import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const THAI_SPACE = /\s+/gu;

export function compactThai(text) {
  return String(text ?? "")
    .replace(THAI_SPACE, "")
    .replace(/[^\p{Script=Thai}0-9]/gu, "");
}

export async function extractPdfPlainText(pdfBytes) {
  const doc = await getDocument({ data: pdfBytes, useSystemFonts: true }).promise;
  let out = "";
  for (let p = 1; p <= doc.numPages; p += 1) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    out += `${content.items.map((item) => item.str).join(" ")}\n`;
  }
  return compactThai(out);
}

/** shortcut: PDF คู่มือไปรษณีย์เป็นคอลัมน์เขต/อำเภอ — จับชื่อตำบล + รหัส 5 หลักใกล้ชื่อในแท็กซ์ */
export function postalMapFromPdfText(pdfCompact, subdistricts) {
  const map = {};
  for (const sub of subdistricts) {
    const key = sub.code;
    const name = compactThai(sub.subdistrict);
    if (!name || name.length < 2) continue;
    let idx = 0;
    const codes = new Set();
    while (idx < pdfCompact.length) {
      const at = pdfCompact.indexOf(name, idx);
      if (at < 0) break;
      const slice = pdfCompact.slice(at, at + name.length + 40);
      const matches = slice.match(/\d{5}/g) ?? [];
      for (const zip of matches) codes.add(zip);
      idx = at + name.length;
    }
    if (codes.size > 0) map[key] = [...codes];
  }
  return map;
}