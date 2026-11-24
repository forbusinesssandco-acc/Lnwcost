import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { formatDisplayDate } from "@/lib/dates";
import { bahtText } from "@/lib/po/baht-text";
import { poTotals } from "@/lib/po/money";
import type { PoDocumentInput } from "@/lib/po/types";
import { formatBaht } from "@/utils/format";

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const M = 40;
const INK = rgb(0.11, 0.12, 0.14);
const MUTED = rgb(0.29, 0.32, 0.36);
const HAIR = rgb(0.76, 0.79, 0.83);
const BLUE = rgb(30 / 255, 111 / 255, 217 / 255);
const CONTENT_W = PAGE_W - M * 2;

const COLS = [
  { label: "ลำดับ", en: "No.", w: 32 },
  { label: "รายการ", en: "Description", w: 198 },
  { label: "จำนวน", en: "Qty", w: 44 },
  { label: "หน่วย", en: "Unit", w: 42 },
  { label: "ราคา/หน่วย", en: "Unit price", w: 68 },
  { label: "ส่วนลด", en: "Discount", w: 56 },
  { label: "จำนวนเงิน", en: "Amount", w: 75 },
] as const;

function wrap(text: string, font: PDFFont, size: number, max: number): string[] {
  const lines: string[] = [];
  const source = text.replace(/\r/g, "");
  for (const paragraph of (source.length ? source : "").split("\n")) {
    let current = "";
    for (const ch of paragraph) {
      const next = current + ch;
      if (current && font.widthOfTextAtSize(next, size) > max) {
        lines.push(current);
        current = ch.trim() ? ch : "";
      } else current = next;
    }
    lines.push(current);
  }
  return lines.length ? lines : [""];
}

function moneyLabel(value: string): string {
  return formatBaht(value);
}

function blankMoney(value: string): string {
  return Number(value) === 0 ? "" : formatBaht(value);
}

export async function buildPurchaseOrderPdf(input: PoDocumentInput, fontBytes: Uint8Array): Promise<Uint8Array> {
  const totals = poTotals(input.lines, input.billDiscount, input.includeVat);
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: true });
  let logo: PDFImage | null = null;
  if (input.logoPng && input.logoPng.byteLength > 8) {
    try {
      const png = input.logoPng[0] === 0x89 && input.logoPng[1] === 0x50;
      const jpg = input.logoPng[0] === 0xff && input.logoPng[1] === 0xd8;
      if (png) logo = await doc.embedPng(input.logoPng);
      else if (jpg) logo = await doc.embedJpg(input.logoPng);
    } catch {
      logo = null;
    }
  }

  let page = doc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - M;

  const text = (target: PDFPage, value: string, x: number, baseline: number, size: number, color = INK) => {
    if (!value) return;
    target.drawText(value, { x, y: baseline, size, font, color });
  };

  const rule = (target: PDFPage, top: number, color = HAIR, thickness = 0.6) => {
    target.drawLine({
      start: { x: M, y: top },
      end: { x: PAGE_W - M, y: top },
      thickness,
      color,
    });
  };

  function drawHeader(first: boolean) {
    if (!first) {
      text(page, `ใบสั่งซื้อ  ${input.number}`, M, y - 12, 10);
      y -= 22;
      rule(page, y, BLUE, 1.25);
      y -= 14;
      return;
    }

    const logoH = 58;
    if (logo) {
      const scale = Math.min(logoH / logo.height, 92 / logo.width);
      const w = logo.width * scale;
      const h = logo.height * scale;
      page.drawImage(logo, { x: M, y: y - h, width: w, height: h });
    }
    const textX = M + (logo ? 100 : 0);
    const rightW = 150;
    let cursor = y - 13;
    const nameLines = wrap(input.company.legalName, font, 12, CONTENT_W - (logo ? 100 : 0) - rightW);
    for (const line of nameLines) {
      text(page, line, textX, cursor, 12);
      cursor -= 15;
    }
    const meta = [
      input.company.address,
      [input.company.phone ? `โทร ${input.company.phone}` : "", input.company.email].filter(Boolean).join("  "),
      [input.company.taxId ? `เลขประจำตัวผู้เสียภาษี ${input.company.taxId}` : "", input.company.branch]
        .filter(Boolean)
        .join("  "),
    ].filter(Boolean);
    for (const block of meta) {
      for (const line of wrap(block, font, 8, CONTENT_W - (logo ? 100 : 0) - rightW)) {
        text(page, line, textX, cursor, 8, MUTED);
        cursor -= 11;
      }
    }

    const title = "ใบสั่งซื้อ";
    const titleW = font.widthOfTextAtSize(title, 16);
    text(page, title, PAGE_W - M - titleW, y - 16, 16);
    const number = input.number || "—";
    const numberLabel = `เลขที่  ${number}`;
    text(page, numberLabel, PAGE_W - M - font.widthOfTextAtSize(numberLabel, 9), y - 32, 9);
    const dateLabel = `วันที่  ${formatDisplayDate(input.docDate) || "—"}`;
    text(page, dateLabel, PAGE_W - M - font.widthOfTextAtSize(dateLabel, 9), y - 44, 9);

    y = Math.min(cursor, y - logoH) - 8;
    rule(page, y, BLUE, 1.5);
    y -= 12;
  }

  function drawParties() {
    const rows: [string, string, string, string][] = [
      ["ผู้ขาย", input.sellerName, "ผู้ติดต่อ", input.sellerContact],
      ["ที่อยู่", input.sellerAddress, "วันที่กำหนดส่ง", formatDisplayDate(input.deliveryDate)],
      ["เลขประจำตัวผู้เสียภาษี", input.sellerTaxId, "เงื่อนไขการชำระ", input.paymentTerms],
      ["โทร", input.sellerPhone, "ผู้สั่งซื้อ", input.company.buyerName],
    ];
    const colW = (CONTENT_W - 16) / 2;
    const prepared = rows.map(([l1, v1, l2, v2]) => {
      const left = wrap(v1 || "—", font, 9, colW - 8);
      const right = wrap(v2 || "—", font, 9, colW - 8);
      const height = 12 + Math.max(left.length, right.length) * 12;
      return { l1, left, l2, right, height };
    });
    const boxH = prepared.reduce((sum, row) => sum + row.height, 8);
    page.drawRectangle({
      x: M,
      y: y - boxH,
      width: CONTENT_W,
      height: boxH,
      borderColor: HAIR,
      borderWidth: 0.7,
    });
    let rowTop = y - 4;
    for (const row of prepared) {
      text(page, row.l1, M + 8, rowTop - 11, 7.5, MUTED);
      text(page, row.l2, M + 8 + colW, rowTop - 11, 7.5, MUTED);
      row.left.forEach((line, index) => text(page, line, M + 8, rowTop - 23 - index * 12, 9));
      row.right.forEach((line, index) => text(page, line, M + 8 + colW, rowTop - 23 - index * 12, 9));
      rowTop -= row.height;
    }
    y -= boxH + 14;
  }

  function drawTableHeader() {
    let x = M;
    const headTop = y;
    for (const col of COLS) {
      text(page, col.label, x + 4, headTop - 11, 8);
      text(page, col.en, x + 4, headTop - 21, 6.5, MUTED);
      x += col.w;
    }
    y -= 26;
    rule(page, y);
    y -= 8;
  }

  function newPage(first: boolean) {
    if (!first) {
      page = doc.addPage([PAGE_W, PAGE_H]);
      y = PAGE_H - M;
    }
    drawHeader(first);
    if (first) drawParties();
    drawTableHeader();
  }

  newPage(true);

  input.lines.forEach((line, index) => {
    const desc = wrap(line.description || "—", font, 8.5, COLS[1].w - 8);
    const rowH = Math.max(16, desc.length * 11);
    if (y - rowH < 120) newPage(false);
    let x = M;
    const base = y - 10;
    text(page, String(index + 1), x + 4, base, 8.5);
    x += COLS[0].w;
    desc.forEach((part, lineIndex) => text(page, part, x + 4, base - lineIndex * 11, 8.5));
    x += COLS[1].w;
    const qty = line.quantity.trim();
    text(page, qty, x + COLS[2].w - 6 - font.widthOfTextAtSize(qty, 8.5), base, 8.5);
    x += COLS[2].w;
    text(page, line.unit, x + 4, base, 8.5);
    x += COLS[3].w;
    const price = moneyLabel(totals.lineAmounts[index] ? line.unitPrice : "0");
    text(page, price, x + COLS[4].w - 6 - font.widthOfTextAtSize(price, 8.5), base, 8.5);
    x += COLS[4].w;
    const discount = blankMoney(line.discount || "0");
    text(page, discount, x + COLS[5].w - 6 - font.widthOfTextAtSize(discount, 8.5), base, 8.5);
    x += COLS[5].w;
    const amount = moneyLabel(totals.lineAmounts[index] ?? "0.00");
    text(page, amount, x + COLS[6].w - 4 - font.widthOfTextAtSize(amount, 8.5), base, 8.5);
    y -= rowH;
    rule(page, y + 2, HAIR, 0.4);
    y -= 6;
  });

  const footerBlock = input.includeVat ? 118 : 104;
  if (y - footerBlock < 108) newPage(false);

  const totalRows: [string, string][] = [
    ["รวมเงิน", moneyLabel(totals.subtotal)],
    ["ส่วนลด", moneyLabel(totals.billDiscount)],
  ];
  if (input.includeVat) totalRows.push(["ภาษีมูลค่าเพิ่ม 7%", moneyLabel(totals.vat)]);
  totalRows.push(["รวมเงินทั้งสิ้น", moneyLabel(totals.net)]);

  let totalY = y - 4;
  for (const [label, value] of totalRows) {
    const strong = label === "รวมเงินทั้งสิ้น";
    const size = strong ? 10 : 8.5;
    text(page, label, PAGE_W - M - 168, totalY - size, size, strong ? INK : MUTED);
    text(page, value, PAGE_W - M - font.widthOfTextAtSize(value, size), totalY - size, size);
    totalY -= strong ? 16 : 13;
  }
  y = totalY - 6;
  const words = `(${bahtText(totals.net)})`;
  for (const line of wrap(words, font, 9, CONTENT_W)) {
    text(page, line, M, y - 11, 9);
    y -= 13;
  }

  y -= 18;
  if (y < 96) {
    page = doc.addPage([PAGE_W, PAGE_H]);
    y = PAGE_H - M - 24;
  }
  const signW = CONTENT_W / 3;
  const signs = ["ผู้สั่งซื้อ", "ผู้รับสินค้า", "ผู้อนุมัติ"];
  signs.forEach((label, index) => {
    const x = M + signW * index;
    const labelW = font.widthOfTextAtSize(label, 8.5);
    text(page, label, x + (signW - labelW) / 2, y, 8.5, MUTED);
    const lineY = y - 42;
    page.drawLine({
      start: { x: x + 18, y: lineY },
      end: { x: x + signW - 18, y: lineY },
      thickness: 0.6,
      color: HAIR,
    });
    if (index === 0 && input.company.buyerName) {
      const name = input.company.buyerName;
      text(page, name, x + (signW - font.widthOfTextAtSize(name, 8)) / 2, lineY - 14, 8);
    }
  });

  const pages = doc.getPages();
  pages.forEach((item, index) => {
    const mark = `${index + 1} / ${pages.length}`;
    text(item, mark, PAGE_W - M - font.widthOfTextAtSize(mark, 8), 22, 8, MUTED);
  });

  return doc.save();
}

let fontBytes: Promise<Uint8Array> | null = null;

export function loadPoFont(): Promise<Uint8Array> {
  fontBytes ??= fetch("/fonts/Sarabun-Regular.ttf").then(async (response) => {
    if (!response.ok) throw new Error("font");
    return new Uint8Array(await response.arrayBuffer());
  });
  return fontBytes;
}
