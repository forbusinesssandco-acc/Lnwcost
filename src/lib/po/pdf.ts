import fontkit from "@pdf-lib/fontkit";
import { SUPPLIER_LABEL } from "@/constants/supplier-display";
import { PDFDocument, rgb, type PDFImage, type PDFPage, type RGB } from "pdf-lib";
import { formatDisplayDate } from "@/lib/dates";
import { signatureDateFilledLabel, signatureDateSegmentInk } from "@/lib/po/signature-date-line";
import { bahtText } from "@/lib/po/baht-text";
import {
  netPayableAfterWht,
  sumBillingIncludedInvoices,
  vatBaseFromTotals,
} from "@/lib/po/billing-note";
import { poTotals } from "@/lib/po/money";
import { issuedDocLayoutTheme } from "@/lib/po/issued-doc-layouts";
import { issuedDocFields } from "@/lib/po/issued-doc-fields";
import { issuedDocKindFromTitle } from "@/lib/po/issued-doc-labels";
import { resolveSignatureSlots } from "@/lib/po/signature-slots";
import { formatBranchDisplay } from "@/lib/party-branch";
import { formatPartyTaxIdDisplay } from "@/lib/parties/format-identifiers";
import { formatPartyPhoneDisplay } from "@/lib/parties/format-phones";
import type { PoDocumentInput } from "@/lib/po/types";
import { formatBaht } from "@/utils/format";

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const INK = rgb(0.11, 0.12, 0.14);
const MUTED = rgb(0.29, 0.32, 0.36);
const HAIR = rgb(0.76, 0.79, 0.83);
const TABLE_HEAD_FILL = rgb(0.94, 0.95, 0.97);
const PARTY_FILL = rgb(0.97, 0.98, 0.99);

const COLS = [
  { label: "ลำดับ", en: "No.", w: 32 },
  { label: "รายการ", en: "Description", w: 198 },
  { label: "จำนวน", en: "Qty", w: 44 },
  { label: "หน่วย", en: "Unit", w: 42 },
  { label: "ราคา/หน่วย", en: "Unit price", w: 68 },
  { label: "ส่วนลด", en: "Discount", w: 56 },
  { label: "จำนวนเงิน", en: "Amount", w: 75 },
] as const;

/** มาตรา 86/4 — ชนิด/ประเภทระหว่างรายการกับจำนวน */
const TAX_INVOICE_COLS = [
  { label: "ลำดับ", en: "No.", w: 28 },
  { label: "รายการ", en: "Description", w: 118 },
  { label: "ชนิด", en: "Kind", w: 50 },
  { label: "ประเภท", en: "Category", w: 50 },
  { label: "จำนวน", en: "Qty", w: 40 },
  { label: "หน่วย", en: "Unit", w: 38 },
  { label: "ราคา/หน่วย", en: "Unit price", w: 62 },
  { label: "ส่วนลด", en: "Discount", w: 48 },
  { label: "จำนวนเงิน", en: "Amount", w: 71 },
] as const;

const DELIVERY_NOTE_COLS = [
  { label: "ลำดับ", en: "No.", w: 32 },
  { label: "รายการ", en: "Description", w: 318 },
  { label: "จำนวน", en: "Qty", w: 50 },
  { label: "หน่วย", en: "Unit", w: 50 },
  { label: "หมายเหตุ", en: "Note", w: 65 },
] as const;

type TableColDef = { label: string; en: string; w: number };

type ColAlign = "left" | "center" | "right";

/** หัวคอลัมน์ไทย — รายการกึ่งกลาง ตัวเลขชิดขวา ที่เหลือกึ่งกลาง */
const COL_TH_ALIGN: ColAlign[] = ["center", "center", "center", "center", "right", "right", "right"];
/** ข้อมูลในแถว — ตามแบบฟอร์ม PO */
const COL_DATA_ALIGN: ColAlign[] = ["center", "left", "center", "center", "right", "right", "right"];
const TAX_INVOICE_COL_TH_ALIGN: ColAlign[] = [
  "center",
  "center",
  "center",
  "center",
  "center",
  "center",
  "right",
  "right",
  "right",
];
const TAX_INVOICE_COL_DATA_ALIGN: ColAlign[] = [
  "center",
  "left",
  "center",
  "center",
  "center",
  "center",
  "right",
  "right",
  "right",
];
const DELIVERY_NOTE_COL_TH_ALIGN: ColAlign[] = ["center", "center", "center", "center", "left"];
const DELIVERY_NOTE_COL_DATA_ALIGN: ColAlign[] = ["center", "left", "center", "center", "left"];

function isThaiChar(ch: string): boolean {
  const code = ch.codePointAt(0) ?? 0;
  return code >= 0x0e00 && code <= 0x0e7f;
}

function normalizeInk(value: string): string {
  return value.replace(/\r/g, "").normalize("NFC");
}

function isWhitespaceToken(token: string): boolean {
  return /^\s+$/.test(token);
}

/** Words and whitespace chunks (spaces stay attached for wrap decisions). */
function lineTokens(paragraph: string): string[] {
  return paragraph.split(/(\s+)/).filter((part) => part.length > 0);
}

function splitOversizedToken(
  token: string,
  max: number,
  measure: (value: string) => number,
): string[] {
  if (!token || isWhitespaceToken(token) || measure(token) <= max) return [token];
  const parts: string[] = [];
  let current = "";
  for (const ch of token) {
    const next = current + ch;
    if (current && measure(next) > max) {
      parts.push(current);
      current = ch;
    } else current = next;
  }
  if (current) parts.push(current);
  return parts;
}

/** Break at spaces; keep whole words when they fit. Split only tokens wider than the column. */
function wrap(text: string, size: number, max: number, measure: (value: string) => number): string[] {
  const lines: string[] = [];
  const source = normalizeInk(text);
  for (const paragraph of (source.length ? source : "").split("\n")) {
    const tokens = lineTokens(paragraph).flatMap((token) => splitOversizedToken(token, max, measure));
    let current = "";
    for (const token of tokens) {
      const next = current + token;
      if (current && measure(next) > max) {
        lines.push(current.trimEnd());
        current = isWhitespaceToken(token) ? "" : token;
      } else current = next;
    }
    if (current.length > 0) lines.push(current.trimEnd());
  }
  return lines.length ? lines : [""];
}

/** @internal tests */
export function wrapPoText(
  text: string,
  size: number,
  max: number,
  measure: (value: string) => number,
): string[] {
  return wrap(text, size, max, measure);
}

/** แกน Y ของค่าบรรทัดแรกในแถว party (หัวข้อกับค่าบรรทัดเดียวกัน) */
const PARTY_LAYOUT_VALUE_BASELINE = 11;
/** ช่อง baseline เงื่อนไขท้ายคอลัมน์ — ใต้ขอบล่าง stack */
const PARTY_LAYOUT_FOOTER_SLOT = 25;
const PARTY_LAYOUT_VALUE_LEAD = 13;
/** หางตัวอักษรใต้ baseline — ใช้คำนวณขอบล่างกล่อง */
const PARTY_LAYOUT_INK_PAD = 4;
/** ระยะแถวค่าเดียวกับ stackParty (+2 ใต้ baseline) */
const PARTY_LAYOUT_ROW_TAIL = 2;

export function partyStackLastValueBaseline(
  rows: { lines: string[]; height: number }[],
  top: number,
): number {
  let rowTop = top;
  let lastBaseline = top - PARTY_LAYOUT_VALUE_BASELINE;
  for (const row of rows) {
    const lastIndex = Math.max(0, row.lines.length - 1);
    lastBaseline = rowTop - PARTY_LAYOUT_VALUE_BASELINE - lastIndex * PARTY_LAYOUT_VALUE_LEAD;
    rowTop -= row.height;
  }
  return lastBaseline;
}

/** จุดต่ำสุดของข้อความในคอลัมน์ party (แกน Y ของ pdf-lib ลงต่ำ) */
export function partyStackLowestY(
  rows: { lines: string[]; height: number }[],
  top: number,
): number {
  return partyStackLastValueBaseline(rows, top) - PARTY_LAYOUT_INK_PAD;
}

/** แถวเงื่อนไขใช้ช่องเดียวกับค่าแถวถัดไปใน stack — ไม่ยึด baseline แถวสุดท้ายตรงๆ */
export function partyFooterBaselineAfterStack(
  rows: { lines: string[]; height: number }[],
  top: number,
): number {
  const stackEndTop = top - rows.reduce((sum, row) => sum + row.height, 0);
  return stackEndTop - PARTY_LAYOUT_FOOTER_SLOT;
}

export function partyFooterBlockHeight(lineCount: number): number {
  if (lineCount <= 0) return 0;
  const firstRow = PARTY_LAYOUT_VALUE_BASELINE + PARTY_LAYOUT_ROW_TAIL;
  return firstRow + Math.max(0, lineCount - 1) * 12;
}

/** ความสูงคอลัมน์ขวา party รวมแถวเงื่อนไขใต้ stack (PQT) */
export function partyColumnExtentWithFooter(
  rows: { height: number }[],
  footerLineCount: number,
): number {
  const stackH = rows.reduce((sum, row) => sum + row.height, 0);
  if (footerLineCount <= 0) return stackH;
  return stackH + PARTY_LAYOUT_FOOTER_SLOT + partyFooterBlockHeight(footerLineCount);
}

export function partyFooterClearsStackInk(
  rows: { lines: string[]; height: number }[],
  top: number,
  footerSize = 8.5,
): boolean {
  const stackLow = partyStackLowestY(rows, top);
  const footerBaseline = partyFooterBaselineAfterStack(rows, top);
  return footerBaseline + footerSize * 0.85 <= stackLow - PARTY_LAYOUT_INK_PAD;
}

function moneyLabel(value: string): string {
  return formatBaht(value);
}

async function embedRaster(doc: PDFDocument, bytes: Uint8Array): Promise<PDFImage | null> {
  if (bytes.byteLength < 8) return null;
  try {
    const png = bytes[0] === 0x89 && bytes[1] === 0x50;
    const jpg = bytes[0] === 0xff && bytes[1] === 0xd8;
    if (png) return await doc.embedPng(bytes);
    if (jpg) return await doc.embedJpg(bytes);
  } catch {
    return null;
  }
  return null;
}

function blankMoney(value: string): string {
  return Number(value) === 0 ? "" : formatBaht(value);
}

type GlyphCommand = { command: string; args: number[] };

/** SVG y grows downward. pdf-lib flips it back, which keeps สระบน above the base. */
function glyphToSvgPath(commands: GlyphCommand[], yOffset: number): string {
  let path = "";
  let cursorX = 0;
  let cursorY = 0;
  const point = (glyphX: number, glyphY: number) =>
    `${glyphX.toFixed(2)} ${(-(glyphY + yOffset)).toFixed(2)}`;
  for (const command of commands) {
    const args = command.args;
    if (command.command === "moveTo") {
      path += `M ${point(args[0] ?? 0, args[1] ?? 0)} `;
      cursorX = args[0] ?? 0;
      cursorY = args[1] ?? 0;
    } else if (command.command === "lineTo") {
      path += `L ${point(args[0] ?? 0, args[1] ?? 0)} `;
      cursorX = args[0] ?? 0;
      cursorY = args[1] ?? 0;
    } else if (command.command === "quadraticCurveTo") {
      const controlX = args[0] ?? 0;
      const controlY = args[1] ?? 0;
      const endX = args[2] ?? 0;
      const endY = args[3] ?? 0;
      const c1 = point(cursorX + (2 / 3) * (controlX - cursorX), cursorY + (2 / 3) * (controlY - cursorY));
      const c2 = point(endX + (2 / 3) * (controlX - endX), endY + (2 / 3) * (controlY - endY));
      path += `C ${c1} ${c2} ${point(endX, endY)} `;
      cursorX = endX;
      cursorY = endY;
    } else if (command.command === "bezierCurveTo") {
      path += `C ${point(args[0] ?? 0, args[1] ?? 0)} ${point(args[2] ?? 0, args[3] ?? 0)} ${point(args[4] ?? 0, args[5] ?? 0)} `;
      cursorX = args[4] ?? 0;
      cursorY = args[5] ?? 0;
    } else if (command.command === "closePath") {
      path += "Z ";
    }
  }
  return path;
}

/** ชื่อไฟล์ดาวน์โหลดจากเลขที่เอกสาร */
export function issuedDocPdfFileName(docNumber: string): string {
  const trimmed = docNumber
    .trim()
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ");
  if (!trimmed) return "document.pdf";
  return /\.pdf$/i.test(trimmed) ? trimmed : `${trimmed}.pdf`;
}

export function issuedDocPngFileNames(docNumber: string, pageCount: number): string[] {
  const base = issuedDocPdfFileName(docNumber).replace(/\.pdf$/i, "");
  const pages = Math.max(1, Math.floor(pageCount));
  if (pages <= 1) return [`${base}.png`];
  return Array.from({ length: pages }, (_, i) => `${base}-p${i + 1}.png`);
}

export async function buildPurchaseOrderPdf(
  rawInput: PoDocumentInput,
  fontBytes: Uint8Array,
): Promise<Uint8Array> {
  const input: PoDocumentInput = {
    ...rawInput,
    sellerTaxId: formatPartyTaxIdDisplay(rawInput.sellerTaxId),
    sellerPhone: formatPartyPhoneDisplay(rawInput.sellerPhone),
    company: { ...rawInput.company, phone: formatPartyPhoneDisplay(rawInput.company.phone) },
  };
  const layout = issuedDocLayoutTheme(input.issuedDocLayout);
  const M = layout.margin;
  const CONTENT_W = PAGE_W - M * 2;
  const accent = rgb(layout.accent[0], layout.accent[1], layout.accent[2]);
  const salesParty = input.partyLayout === "sales";
  const docTitle = input.docTitle?.trim() || (salesParty ? "ใบเสนอราคา" : "ใบสั่งซื้อ");
  const salesQuote = docTitle === "ใบเสนอราคา";
  const billingNote = docTitle === "ใบวางบิล";
  const salesInvoice = docTitle === "ใบแจ้งหนี้";
  const taxInvoice = docTitle === "ใบกำกับภาษี";
  const deliveryNote = docTitle === "ใบส่งสินค้า";
  const receipt = docTitle === "ใบเสร็จรับเงิน";
  const issuedKind = issuedDocKindFromTitle(docTitle);
  const docFields = issuedKind ? issuedDocFields(issuedKind) : null;
  const paymentBlockPdf =
    docFields?.paymentBlockPdf ?? Boolean(salesQuote || salesInvoice || billingNote);
  const docSubtitle = salesQuote ? "QUOTATION" : taxInvoice ? "TAX INVOICE" : "";
  const salesWhtDoc = billingNote || salesInvoice || taxInvoice;
  const tableCols: readonly TableColDef[] = taxInvoice
    ? TAX_INVOICE_COLS
    : deliveryNote
      ? DELIVERY_NOTE_COLS
      : COLS;
  const tableColThAlign = taxInvoice
    ? TAX_INVOICE_COL_TH_ALIGN
    : deliveryNote
      ? DELIVERY_NOTE_COL_TH_ALIGN
      : COL_TH_ALIGN;
  const tableColDataAlign = taxInvoice
    ? TAX_INVOICE_COL_DATA_ALIGN
    : deliveryNote
      ? DELIVERY_NOTE_COL_DATA_ALIGN
      : COL_DATA_ALIGN;
  const totals = poTotals(input.lines, input.billDiscount, input.includeVat);
  const doc = await PDFDocument.create();
  const numberLabel = input.number.trim();
  if (numberLabel) {
    doc.setTitle(numberLabel);
    doc.setSubject(docTitle);
  }
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: false });
  const shaped = await fontkit.create(fontBytes);
  const shapedUnits = shaped.unitsPerEm;
  const logo = input.logoPng ? await embedRaster(doc, input.logoPng) : null;
  const footerSlots = resolveSignatureSlots(input);
  const slotSignatures = await Promise.all(
    footerSlots.map((slot) => (slot.signaturePng ? embedRaster(doc, slot.signaturePng) : null)),
  );

  let page = doc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - M;

  const hasThai = (value: string) => /[\u0e00-\u0e7f]/i.test(value);

  const shapedWidthAt = (value: string, size: number) => {
    const run = shaped.layout(normalizeInk(value));
    const scale = size / shapedUnits;
    return run.positions.reduce((width, position) => width + position.xAdvance * scale, 0);
  };

  const measureWidthAt = (value: string, size: number) => {
    const normalized = normalizeInk(value);
    if (!hasThai(normalized)) return font.widthOfTextAtSize(normalized, size);
    let width = 0;
    let latin = "";
    let thai = "";
    const flushLatin = () => {
      if (!latin) return;
      width += font.widthOfTextAtSize(latin, size);
      latin = "";
    };
    const flushThai = () => {
      if (!thai) return;
      width += shapedWidthAt(thai, size);
      thai = "";
    };
    for (const ch of normalized) {
      if (isThaiChar(ch)) {
        flushLatin();
        thai += ch;
        continue;
      }
      flushThai();
      latin += ch;
    }
    flushLatin();
    flushThai();
    return width;
  };

  const wrapInk = (value: string, size: number, max: number) =>
    wrap(value, size, max, (segment) => measureWidthAt(segment, size));

  const drawLayouted = (
    target: PDFPage,
    value: string,
    x: number,
    baseline: number,
    size: number,
    color: RGB,
  ) => {
    const run = shaped.layout(normalizeInk(value));
    const scale = size / shapedUnits;
    let pen = 0;
    for (let index = 0; index < run.glyphs.length; index += 1) {
      const glyph = run.glyphs[index];
      const position = run.positions[index];
      if (!glyph || !position) continue;
      const commands = (glyph.path as { commands?: GlyphCommand[] } | undefined)?.commands ?? [];
      const path = glyphToSvgPath(commands, position.yOffset);
      if (path) {
        target.drawSvgPath(path, {
          x: x + (pen + position.xOffset) * scale,
          y: baseline,
          scale,
          color,
        });
      }
      pen += position.xAdvance;
    }
  };

  const text = (target: PDFPage, value: string, x: number, baseline: number, size: number, color: RGB = INK) => {
    if (!value) return;
    const normalized = normalizeInk(value);
    if (!hasThai(normalized)) {
      target.drawText(normalized, { x, y: baseline, size, font, color });
      return;
    }
    // มาสก์วาด path ไทย — opacity 0 ไม่ให้ pdf.js เรนเดอร์ตัวอักษรขาวทับเป็นกล่องดำ
    target.drawText(normalized, { x, y: baseline, size, font, color, opacity: 0 });
    drawLayouted(target, normalized, x, baseline, size, color);
  };

  const rule = (target: PDFPage, top: number, color = HAIR, thickness = 0.6) => {
    target.drawLine({
      start: { x: M, y: top },
      end: { x: PAGE_W - M, y: top },
      thickness,
      color,
    });
  };

  const colPad = 4;

  function colAlignedX(colX: number, colW: number, textW: number, align: ColAlign): number {
    if (align === "center") return colX + (colW - textW) / 2;
    if (align === "right") return colX + colW - colPad - textW;
    return colX + colPad;
  }

  function colText(
    value: string,
    colX: number,
    colW: number,
    baseline: number,
    size: number,
    align: ColAlign,
    color: RGB = INK,
  ) {
    if (!value) return;
    const normalized = normalizeInk(value);
    const tw = measureWidthAt(normalized, size);
    text(page, value, colAlignedX(colX, colW, tw, align), baseline, size, color);
  }

  function companyMetaBlocks(): string[] {
    const companyEmail = input.company.email.trim();
    const issuerBranchLabel = formatBranchDisplay({
      branch: input.issuerBranch?.trim() || input.company.branch,
      branchCode: input.issuerBranchCode ?? "",
    });
    const taxBlock = [
      input.company.taxId ? `เลขประจำตัวผู้เสียภาษี ${input.company.taxId}` : "",
      issuerBranchLabel,
      input.issuerBranchCode?.trim() ? `รหัสสาขา ${input.issuerBranchCode.trim()}` : "",
    ]
      .filter(Boolean)
      .join("  ");
    const contactBlock = [
      input.company.phone ? `โทร ${input.company.phone}` : "",
      companyEmail ? `อีเมล ${companyEmail}` : "",
    ]
      .filter(Boolean)
      .join("  ");
    return [input.company.address, taxBlock, contactBlock].filter((block) => block.trim());
  }

  type DocMetaEntry = { label: string; value?: string; muted?: boolean };

  function docMetaRightEntries(): DocMetaEntry[] {
    const rows: DocMetaEntry[] = [];
    const copy = input.documentCopyLabel?.trim() ?? "";
    if (copy && taxInvoice) rows.push({ label: copy, muted: true });
    rows.push({ label: "เลขที่", value: input.number || "—" });
    rows.push({ label: "วันที่", value: formatDisplayDate(input.docDate) || "—" });
    const customerRef = input.customerReferenceNo?.trim() ?? "";
    if (customerRef) rows.push({ label: "อ้างอิง", value: customerRef });
    const bookNo = input.taxInvoiceBookNo?.trim() ?? "";
    if (bookNo) rows.push({ label: "เล่มที่", value: bookNo });
    return rows;
  }

  function drawDocMetaRight(top: number) {
    const entries = docMetaRightEntries();
    const size = 9;
    const gap = 8;
    const paired = entries.filter((row): row is DocMetaEntry & { value: string } => row.value != null);
    const maxValueW =
      paired.length > 0 ? Math.max(...paired.map((row) => font.widthOfTextAtSize(row.value, size))) : 0;
    const valueStartX = PAGE_W - M - maxValueW;
    const labelAnchorX = valueStartX - gap;

    let lineY = top - 16;
    for (const entry of entries) {
      const color = entry.muted ? MUTED : INK;
      if (entry.value == null) {
        const w = font.widthOfTextAtSize(entry.label, size);
        text(page, entry.label, PAGE_W - M - w, lineY, size, color);
      } else {
        const labelW = font.widthOfTextAtSize(entry.label, size);
        const valueW = font.widthOfTextAtSize(entry.value, size);
        text(page, entry.label, labelAnchorX - labelW, lineY, size, color);
        text(page, entry.value, valueStartX + maxValueW - valueW, lineY, size, color);
      }
      lineY -= 12;
    }
  }

  function drawHeaderContinuation() {
    text(page, `${docTitle}  ${input.number}`, M, y - 12, 10);
    y -= 22;
    rule(page, y, accent, 1.25);
    y -= 14;
  }

  function drawHeaderSplit() {
    const logoH = layout.logoHeight;
    const logoLift = 8; // split-header — ชิดบรรทัดชื่อบริษัท
    if (logo) {
      const scale = Math.min(logoH / logo.height, 92 / logo.width);
      const w = logo.width * scale;
      const h = logo.height * scale;
      page.drawImage(logo, { x: M, y: y - h + logoLift, width: w, height: h });
    }
    const textX = M + (logo ? 100 : 0);
    const rightW = 150;
    let cursor = y - 13;
    for (const line of wrapInk(input.company.legalName, 12, CONTENT_W - (logo ? 100 : 0) - rightW)) {
      text(page, line, textX, cursor, 12);
      cursor -= 15;
    }
    for (const block of companyMetaBlocks()) {
      for (const line of wrapInk(block, 8, CONTENT_W - (logo ? 100 : 0) - rightW)) {
        text(page, line, textX, cursor, 8, MUTED);
        cursor -= 11;
      }
    }
    const titleW = font.widthOfTextAtSize(docTitle, 16);
    const titleBaseline = y - 16;
    text(page, docTitle, PAGE_W - M - titleW, titleBaseline, 16);
    if (docSubtitle) {
      const subW = font.widthOfTextAtSize(docSubtitle, 7.5);
      text(page, docSubtitle, PAGE_W - M - subW, titleBaseline - 13, 7.5, MUTED);
    }
    drawDocMetaRight(titleBaseline - 20);
    const metaCount = docMetaRightEntries().length;
    const metaDepth = metaCount > 0 ? 16 + (metaCount - 1) * 12 : 0;
    y = Math.min(cursor, y - logoH, titleBaseline - (docSubtitle ? 13 : 0) - 20 - metaDepth) - 8;
    rule(page, y, accent, layout.headerRule);
    y -= 12;
  }

  function drawHeader(first: boolean) {
    if (!first) {
      drawHeaderContinuation();
      return;
    }
    drawHeaderSplit();
  }

  const partyHead = input.partySectionTitle?.trim() || SUPPLIER_LABEL;

  function partyFieldHasValue(value: string): boolean {
    const normalized = value.replace(/\u00a0/g, " ").trim();
    if (!normalized) return false;
    if (normalized === "—" || normalized === "-" || normalized === "–") return false;
    return true;
  }

  function partyFieldSets(): { left: [string, string][]; right: [string, string][] } {
    const leftFields: [string, string][] = [
      [partyHead, input.sellerName],
      ["ที่อยู่", input.sellerAddress],
      ["เลขประจำตัวผู้เสียภาษี", input.sellerTaxId],
    ];
    const buyerBranch = input.counterpartyBranch?.trim() ?? "";
    const buyerBranchCode = input.counterpartyBranchCode?.trim() ?? "";
    if (buyerBranch) leftFields.push(["สาขา", buyerBranch]);
    if (buyerBranchCode) leftFields.push(["รหัสสาขา", buyerBranchCode]);
    const counterpartyContactLabel =
      input.counterpartyContactLabel?.trim() || (salesParty ? "ผู้ประสานงาน" : "ผู้ติดต่อ");
    const contactFields: [string, string][] = [
      [counterpartyContactLabel, input.sellerContact],
      ["โทร", input.sellerPhone],
      ["อีเมล", input.sellerEmail],
    ];
    const dueLabel = input.dueDateLabel?.trim() || "วันที่กำหนดส่ง";
    const paymentFields: [string, string][] = salesParty
      ? billingNote
        ? [
            [dueLabel, formatDisplayDate(input.deliveryDate)],
            ["เงื่อนไขเครดิต", input.creditTerms?.trim() ?? ""],
            ["วันนัดรับเช็ค", formatDisplayDate(input.checkPickupDate?.trim() ?? "")],
            ["เงื่อนไขการชำระ", input.paymentTerms],
          ]
        : salesQuote
          ? [
              [dueLabel, formatDisplayDate(input.deliveryDate)],
              ["เงื่อนไขการชำระ", input.paymentTerms],
            ]
          : deliveryNote || receipt
            ? [[dueLabel, formatDisplayDate(input.deliveryDate)]]
            : [
                [dueLabel, formatDisplayDate(input.deliveryDate)],
                ["เงื่อนไขการชำระ", input.paymentTerms],
              ]
      : [
          [dueLabel, formatDisplayDate(input.deliveryDate)],
          ["เงื่อนไขการชำระ", input.paymentTerms],
        ];
    const rightFields = [...contactFields, ...paymentFields];
    const dropEmpty = (fields: [string, string][]) =>
      fields.filter(([, value]) => partyFieldHasValue(value));
    return { left: dropEmpty(leftFields), right: dropEmpty(rightFields) };
  }

  type PartyRow = { label: string; lines: string[]; valueX: number; height: number };

  const partyValueLead = 13;
  const partyLabelBaseline = PARTY_LAYOUT_VALUE_BASELINE;
  const partyLabelSize = 8.5;
  const partyValueSize = 9.5;
  const partyLabelValueGap = 6;

  function stackParty(fields: [string, string][], colW: number, valueSize = partyValueSize): PartyRow[] {
    const innerW = colW - 16;
    const labelColW =
      fields.length > 0
        ? Math.max(...fields.map(([label]) => measureWidthAt(label, partyLabelSize)))
        : 0;
    const valueX = labelColW + partyLabelValueGap;
    const valueWrapW = Math.max(24, innerW - valueX);
    return fields.map(([label, value]) => {
      const lines = wrapInk(value, valueSize, valueWrapW);
      return {
        label,
        lines,
        valueX,
        height: partyLabelBaseline + 2 + Math.max(0, lines.length - 1) * partyValueLead,
      };
    });
  }

  function paintPartyRow(
    row: PartyRow,
    x: number,
    rowTop: number,
    labelSize = partyLabelSize,
    valueSize = partyValueSize,
  ) {
    const baseline = rowTop - partyLabelBaseline;
    text(page, row.label, x, baseline, labelSize, INK);
    row.lines.forEach((line, index) => {
      text(page, line, x + row.valueX, baseline - index * partyValueLead, valueSize, MUTED);
    });
  }

  function quotePartyRightFooterPairs(): [string, string][] {
    return quoteTermsPairs().filter(([, value]) => partyFieldHasValue(value));
  }

  function paintPartyColumn(rows: PartyRow[], x: number, top: number): number {
    let rowTop = top;
    for (const row of rows) {
      paintPartyRow(row, x, rowTop);
      rowTop -= row.height;
    }
    return rowTop;
  }

  function drawPartiesTwoColumn(
    colW: number,
    left: PartyRow[],
    right: PartyRow[],
    rightFooterPairs: [string, string][] = [],
  ) {
    const footerInnerW = colW - 16;
    const footerLineCount = rightFooterPairs.length
      ? inlinePairsFlowLineCount(rightFooterPairs, footerInnerW, PARTY_FOOTER_PAIR_GAP)
      : 0;
    const leftH = left.reduce((sum, row) => sum + row.height, 0);
    const rightStackH = right.reduce((sum, row) => sum + row.height, 0);
    const contentTop = y - 4;
    const rightExtent = partyColumnExtentWithFooter(right, footerLineCount);
    const leftStackLow = partyStackLowestY(left, contentTop);
    const leftExtent = contentTop - leftStackLow;
    const boxH = Math.max(leftExtent, rightExtent, leftH, rightStackH) + 10;

    page.drawRectangle({
      x: M,
      y: y - boxH,
      width: CONTENT_W,
      height: boxH,
      color: layout.partyFill ? PARTY_FILL : undefined,
      borderColor: HAIR,
      borderWidth: 0.7,
    });

    const leftX = M + 8;
    const rightX = M + 8 + colW;
    paintPartyColumn(left, leftX, contentTop);
    paintPartyColumn(right, rightX, contentTop);
    if (rightFooterPairs.length) {
      drawInlinePairsFlow(
        partyFooterBaselineAfterStack(right, contentTop),
        rightFooterPairs,
        footerInnerW,
        rightX,
        PARTY_FOOTER_PAIR_GAP,
      );
    }
    y -= boxH + 14;
  }

  function drawParties() {
    const { left: leftFields, right: rightFields } = partyFieldSets();
    if (!leftFields.length && !rightFields.length) return;

    const colW = (CONTENT_W - 16) / 2;
    const left = stackParty(leftFields, colW);
    const right = stackParty(rightFields, colW);
    const rightFooterPairs = salesParty && salesQuote ? quotePartyRightFooterPairs() : [];
    drawPartiesTwoColumn(colW, left, right, rightFooterPairs);
  }

  function drawBillingIncludedInvoices() {
    const rows = input.billingIncludedInvoices ?? [];
    if (!billingNote || rows.length === 0) return;
    const title = "รายการใบแจ้งหนี้ที่นำมารวม";
    if (rows.length === 1) {
      const row = rows[0]!;
      text(page, title, M, y, 9);
      y -= 12;
      const detail = [
        `เลขที่ ${row.docNumber.trim() || "—"}`,
        `วันที่ ${formatDisplayDate(row.docDate) || row.docDate.trim() || "—"}`,
        `จำนวนเงิน ${moneyLabel(row.amount || "0")}`,
      ].join("    ");
      for (const line of wrapInk(detail, 8.5, CONTENT_W)) {
        text(page, line, M, y, 8.5, MUTED);
        y -= 12;
      }
      rule(page, y, HAIR, 0.4);
      y -= 10;
      return;
    }
    text(page, title, M, y, 9);
    y -= 12;
    const colWidths = [CONTENT_W * 0.42, CONTENT_W * 0.28, CONTENT_W * 0.3];
    const headers = ["เลขที่ใบแจ้งหนี้", "วันที่", "จำนวนเงิน"];
    let x = M;
    const headY = y;
    headers.forEach((label, index) => {
      const w = colWidths[index]!;
      text(page, label, x + 4, headY - 10, 8);
      x += w;
    });
    const lineUnderHead = headY - 20;
    rule(page, lineUnderHead, HAIR, 0.5);
    y = lineUnderHead - 12;
    for (const row of rows) {
      if (y < M + 98) newPage(false, { withTableHeader: false });
      let colX = M;
      const amount = moneyLabel(row.amount || "0");
      const cells = [row.docNumber.trim() || "—", formatDisplayDate(row.docDate) || row.docDate.trim() || "—", amount];
      cells.forEach((value, index) => {
        colText(value, colX, colWidths[index]!, y, 8.5, "left");
        colX += colWidths[index]!;
      });
      y -= 14;
    }
    const lineUnderRows = y;
    rule(page, lineUnderRows, HAIR, 0.4);
    y = lineUnderRows - 12;
    const sum = sumBillingIncludedInvoices(rows);
    const sumLabel = "รวมยอดใบแจ้งหนี้";
    text(page, sumLabel, M, y, 8.5, MUTED);
    const sumText = moneyLabel(sum);
    text(page, sumText, PAGE_W - M - font.widthOfTextAtSize(sumText, 8.5), y, 8.5);
    y -= 16;
  }

  function drawProjectTitle() {
    const subject = input.projectTitle?.trim();
    if (!subject) return;
    let baseline = y - 10;
    text(page, "เรื่อง", M, baseline, 8.5, INK);
    for (const line of wrapInk(subject, 9.5, CONTENT_W - 42)) {
      text(page, line, M + 36, baseline, 9.5, MUTED);
      baseline -= 12;
    }
    y = baseline - 8;
  }

  function quoteTermsPairs(): [string, string][] {
    if (!salesQuote) return [];
    const pick = (doc?: string, company?: string) => (doc?.trim() || company?.trim() || "");
    const rows: [string, string][] = [];
    const validity = pick(input.quoteValidityText, input.company.quoteValidityText);
    const deposit = pick(input.quoteDepositTerms, input.company.quoteDepositTerms);
    if (validity) rows.push(["ยืนราคา", validity]);
    if (deposit) rows.push(["มัดจำ", deposit]);
    return rows;
  }

  function paymentDetailPairs(): [string, string][] {
    if (input.partyLayout !== "sales") return [];
    const pairs: [string, string][] = [];
    const bank = input.company.bankName.trim();
    const account = input.company.bankAccountNumber.trim();
    const name = input.company.bankAccountName.trim();
    const pp = input.company.promptPayId.trim();
    if (bank) pairs.push(["ธนาคาร", bank]);
    if (account) pairs.push(["เลขบัญชี", account]);
    if (name) pairs.push(["ชื่อบัญชี", name]);
    if (pp) pairs.push(["พร้อมเพย์", pp]);
    return pairs;
  }

  const FOOTER_LINE_LEAD = 12;
  const FOOTER_PAIR_SIZE = 8.5;
  const FOOTER_COL_GAP = 10;
  const PARTY_FOOTER_PAIR_GAP = 22;

  function compactPairLineCount(pairs: [string, string][], perRow: number, blockW: number): number {
    if (pairs.length === 0) return 0;
    let lines = 0;
    for (let i = 0; i < pairs.length; ) {
      const n = Math.min(perRow, pairs.length - i);
      const colW = n > 0 ? (blockW - FOOTER_COL_GAP * (n - 1)) / n : blockW;
      let rowLines = 1;
      for (let c = 0; c < n; c += 1) {
        const [label, value] = pairs[i + c]!;
        const prefixW = measureWidthAt(`${label} `, FOOTER_PAIR_SIZE);
        rowLines = Math.max(rowLines, Math.max(1, wrapInk(value, FOOTER_PAIR_SIZE, Math.max(24, colW - prefixW)).length));
      }
      lines += rowLines;
      i += n;
    }
    return lines;
  }

  function drawInlinePairs(
    startBaseline: number,
    pairs: [string, string][],
    blockW: number,
    perRow: number,
    startX = M,
  ): number {
    let baseline = startBaseline;
    for (let i = 0; i < pairs.length; ) {
      const n = Math.min(perRow, pairs.length - i);
      const colW = (blockW - FOOTER_COL_GAP * (n - 1)) / n;
      const row = pairs.slice(i, i + n);
      const valueLines = row.map(([label, value]) => {
        const prefixW = measureWidthAt(`${label} `, FOOTER_PAIR_SIZE);
        return wrapInk(value, FOOTER_PAIR_SIZE, Math.max(24, colW - prefixW));
      });
      const rowLines = Math.max(1, ...valueLines.map((lines) => lines.length));
      for (let lineIndex = 0; lineIndex < rowLines; lineIndex += 1) {
        for (let c = 0; c < row.length; c += 1) {
          const [label] = row[c]!;
          const x = startX + c * (colW + FOOTER_COL_GAP);
          text(page, `${label} `, x, baseline, FOOTER_PAIR_SIZE, MUTED);
          const prefixW = measureWidthAt(`${label} `, FOOTER_PAIR_SIZE);
          const part = valueLines[c]![lineIndex] ?? "";
          if (part) text(page, part, x + prefixW, baseline, FOOTER_PAIR_SIZE, INK);
        }
        baseline -= FOOTER_LINE_LEAD;
      }
      i += n;
    }
    return baseline;
  }

  function inlinePairDrawWidth(label: string, value: string, size: number): number {
    const prefix = `${label} `;
    const body = value?.trim() || "—";
    return measureWidthAt(prefix, size) + measureWidthAt(body, size);
  }

  function inlinePairsFlowLineCount(
    pairs: [string, string][],
    blockW: number,
    minGap: number,
    size = FOOTER_PAIR_SIZE,
  ): number {
    if (pairs.length === 0) return 0;
    let lines = 1;
    let x = 0;
    for (const [label, value] of pairs) {
      const pairW = inlinePairDrawWidth(label, value, size);
      if (x > 0 && x + pairW > blockW) {
        lines += 1;
        x = 0;
      }
      if (x > 0) x += minGap;
      x += pairW;
    }
    return lines;
  }

  /** วางคู่หัวข้อตามความกว้างจริง — ใช้แถวเงื่อนไขใต้ party (หลีกเลี่ยงคอลัมน์เท่ากันที่ทับกัน) */
  function drawInlinePairsFlow(
    startBaseline: number,
    pairs: [string, string][],
    blockW: number,
    startX: number,
    minGap = PARTY_FOOTER_PAIR_GAP,
    size = FOOTER_PAIR_SIZE,
  ): number {
    let baseline = startBaseline;
    let x = startX;
    for (const [label, value] of pairs) {
      const body = value?.trim() || "—";
      const prefix = `${label} `;
      const prefixW = measureWidthAt(prefix, size);
      const pairW = prefixW + measureWidthAt(body, size);
      if (x > startX && x + pairW > startX + blockW) {
        baseline -= FOOTER_LINE_LEAD;
        x = startX;
      }
      if (x > startX) x += minGap;
      text(page, prefix, x, baseline, size, MUTED);
      text(page, body, x + prefixW, baseline, size, INK);
      x += pairW;
    }
    return baseline - FOOTER_LINE_LEAD;
  }

  async function embedPromptPayQr(): Promise<PDFImage | null> {
    if (!input.promptPayQrPng) return null;
    return embedRaster(doc, input.promptPayQrPng);
  }

  const PAYMENT_QR_SIZE = 96;
  const PAYMENT_QR_LIFT = 16;
  /** ช่องว่างหลังบรรทัดยอดรวม/ตัวอักษรก่อนหัวข้อชำระเงิน */
  const PAYMENT_AFTER_TOTALS_GAP = 10;
  /** ช่องว่างหลังรายละเอียดชำระก่อนหัวข้อหมายเหตุ — แยกส่วนชัด ไม่ชิดเกิน */
  const REMARK_AFTER_PAYMENT_GAP = 26;

  type PaymentBlockLayout = { textBottom: number; blockBottom: number };

  function drawPaymentBlock(startY: number, qr: PDFImage | null): PaymentBlockLayout {
    const pairs = paymentDetailPairs();
    if (pairs.length === 0 && !qr) return { textBottom: startY, blockBottom: startY };
    let baseline = startY - 6;
    text(page, "ช่องทางชำระเงิน", M, baseline, FOOTER_PAIR_SIZE, INK);
    baseline -= 14;
    const qrReserve = qr ? PAYMENT_QR_SIZE + 16 : 0;
    const blockW = CONTENT_W - qrReserve;
    const perRow = 1;
    const pairsTopBaseline = baseline;
    if (pairs.length > 0) {
      baseline = drawInlinePairs(baseline, pairs, blockW, perRow);
    }
    const textBottom = pairs.length > 0 ? baseline - 4 : pairsTopBaseline - FOOTER_LINE_LEAD - 4;
    let blockBottom = textBottom;
    if (qr) {
      const qrY = pairsTopBaseline - PAYMENT_QR_SIZE + PAYMENT_QR_LIFT;
      page.drawImage(qr, {
        x: PAGE_W - M - PAYMENT_QR_SIZE,
        y: qrY,
        width: PAYMENT_QR_SIZE,
        height: PAYMENT_QR_SIZE,
      });
      blockBottom = Math.min(textBottom, qrY - 4);
    }
    return { textBottom, blockBottom };
  }

  function drawRemarksBlock(startY: number): number {
    const remarkText = input.remarks?.trim() ?? "";
    if (!remarkText) return startY;
    const remarkWrapW = Math.max(80, CONTENT_W);
    let remarkBaseline = startY - REMARK_AFTER_PAYMENT_GAP;
    text(page, "หมายเหตุ", M, remarkBaseline, 8.5, INK);
    remarkBaseline -= 14;
    for (const line of wrapInk(remarkText, 8.5, remarkWrapW)) {
      text(page, line, M, remarkBaseline, 8.5, MUTED);
      remarkBaseline -= FOOTER_LINE_LEAD;
    }
    return remarkBaseline - 8;
  }

  /** ระยะจากจุดเริ่มบล็อกชำระเงิน (หลังยอดรวม) ถึงลายเซ็น — mirror drawPaymentBlock + drawRemarksBlock */
  function paymentAndRemarksReserveHeight(
    pairs: [string, string][],
    qr: PDFImage | null,
    blockW: number,
    perRow: number,
    remarkLineCount: number,
  ): number {
    const hasQr = Boolean(qr);
    if (pairs.length === 0 && !hasQr && remarkLineCount === 0) return PAYMENT_AFTER_TOTALS_GAP + 10;
    const pairsHeader = 20;
    const lineCount = pairs.length ? compactPairLineCount(pairs, perRow, blockW) : 0;
    const textBottomOff =
      pairsHeader + (pairs.length > 0 ? lineCount * FOOTER_LINE_LEAD + 4 : FOOTER_LINE_LEAD + 4);
    let blockBottomOff = textBottomOff;
    if (hasQr) {
      blockBottomOff = Math.min(textBottomOff, pairsHeader + PAYMENT_QR_SIZE - PAYMENT_QR_LIFT + 4);
    }
    let footerOff = blockBottomOff;
    if (remarkLineCount > 0) {
      const remarkEndOff =
        textBottomOff + REMARK_AFTER_PAYMENT_GAP + 14 + remarkLineCount * FOOTER_LINE_LEAD + 8;
      footerOff = Math.min(blockBottomOff, remarkEndOff);
    }
    return PAYMENT_AFTER_TOTALS_GAP + footerOff + 10;
  }

  function buildTotalRows(): [string, string][] {
    const totalRows: [string, string][] = [];
    if (deliveryNote) return totalRows;
    if (salesWhtDoc && input.includeVat) {
      const base = vatBaseFromTotals(totals.subtotal, totals.billDiscount);
      totalRows.push(["มูลค่าก่อนหักส่วนลด", moneyLabel(totals.subtotal)]);
      if (Number.parseFloat(totals.billDiscount.replace(/,/g, "")) > 0) {
        totalRows.push(["ส่วนลดท้ายบิล", moneyLabel(totals.billDiscount)]);
      }
      totalRows.push(["ฐานภาษี", moneyLabel(base)]);
      totalRows.push(["ภาษีมูลค่าเพิ่ม 7%", moneyLabel(totals.vat)]);
    } else {
      totalRows.push(["รวมเงิน", moneyLabel(totals.subtotal)]);
      if (Number.parseFloat(totals.billDiscount.replace(/,/g, "")) > 0) {
        totalRows.push(["ส่วนลดท้ายบิล", moneyLabel(totals.billDiscount)]);
      }
      if (input.includeVat) totalRows.push(["ภาษีมูลค่าเพิ่ม 7%", moneyLabel(totals.vat)]);
    }
    totalRows.push(["รวมเงินทั้งสิ้น", moneyLabel(totals.net)]);
    const wht = input.whtAmount?.replace(/,/g, "").trim() ?? "";
    if (salesWhtDoc && wht && Number.parseFloat(wht) > 0) {
      totalRows.push(["หัก ณ ที่จ่าย", moneyLabel(wht)]);
      totalRows.push(["ยอดรับสุทธิ", moneyLabel(netPayableAfterWht(totals.net, wht))]);
    }
    return totalRows;
  }

  function totalsSectionReserveHeight(totalRows: [string, string][]): number {
    if (deliveryNote) return 2;
    let h = 4;
    for (const [label] of totalRows) {
      h += label === "รวมเงินทั้งสิ้น" ? 16 : 13;
    }
    return h + 6;
  }

  const tableW = tableCols.reduce((sum, col) => sum + col.w, 0);
  const tableColBounds: number[] = [];
  for (let i = 0, cx = M; i <= tableCols.length; i += 1) {
    tableColBounds.push(cx);
    if (i < tableCols.length) cx += tableCols[i]!.w;
  }

  function drawTableGridLines(top: number, bottom: number) {
    if (!layout.tableGrid) return;
    for (const x of tableColBounds) {
      page.drawLine({
        start: { x, y: top },
        end: { x, y: bottom },
        thickness: 0.45,
        color: HAIR,
      });
    }
    page.drawRectangle({
      x: M,
      y: bottom,
      width: tableW,
      height: top - bottom,
      borderColor: HAIR,
      borderWidth: 0.55,
    });
  }

  function drawTableHeader() {
    let x = M;
    const headTop = y;
    const headerH = 26;
    if (layout.tableHeaderFill) {
      page.drawRectangle({
        x: M,
        y: headTop - headerH,
        width: tableW,
        height: headerH,
        color: TABLE_HEAD_FILL,
      });
    }
    for (let index = 0; index < tableCols.length; index += 1) {
      const col = tableCols[index]!;
      const thAlign = tableColThAlign[index]!;
      const thNorm = normalizeInk(col.label);
      const thW = font.widthOfTextAtSize(thNorm, 8);
      const thX = colAlignedX(x, col.w, thW, thAlign);
      text(page, col.label, thX, headTop - 11, 8);
      const enNorm = normalizeInk(col.en);
      const enW = font.widthOfTextAtSize(enNorm, 6.5);
      const enX = thX + (thW - enW) / 2;
      text(page, col.en, enX, headTop - 21, 6.5, MUTED);
      x += col.w;
    }
    const headerBottom = headTop - headerH;
    drawTableGridLines(headTop, headerBottom);
    y -= headerH;
    rule(page, y);
    y -= 6;
  }

  const pageBottomMin = M + 18;

  function newPage(first: boolean, options?: { withTableHeader?: boolean }) {
    if (!first) {
      page = doc.addPage([PAGE_W, PAGE_H]);
      y = PAGE_H - M;
    }
    drawHeader(first);
    if (first) {
      drawParties();
      drawProjectTitle();
      drawBillingIncludedInvoices();
    }
    if (options?.withTableHeader !== false) drawTableHeader();
  }

  newPage(true);

  const promptPayQr = await embedPromptPayQr();

  const descSize = 8.5;
  /** Room above the next baseline for นิคหิต/ไม้โท (~1.25em) plus a gap. */
  const descLineLead = 14;
  const rowTopPad = 10;
  const tableRowBottomMin = pageBottomMin + 56;
  const inkBelow = (value: string, size: number) => {
    const run = shaped.layout(value);
    const scale = size / shapedUnits;
    let lowest = 0;
    for (let index = 0; index < run.glyphs.length; index += 1) {
      const glyph = run.glyphs[index];
      const position = run.positions[index];
      const box = glyph?.path?.bbox;
      if (!box || !position) continue;
      const bottom = (box.minY + position.yOffset) * scale;
      if (bottom < lowest) lowest = bottom;
    }
    return -lowest;
  };
  input.lines.forEach((line, index) => {
    const descColW = tableCols[1]!.w - 8;
    const desc = wrapInk(line.description || "—", descSize, descColW);
    const lastLine = desc[desc.length - 1] ?? "";
    const belowBaseline = Math.max(10, inkBelow(lastLine, descSize) + 4);
    const rowH = rowTopPad + Math.max(0, desc.length - 1) * descLineLead + belowBaseline;
    if (y - rowH < tableRowBottomMin) newPage(false);
    let x = M;
    const base = y - rowTopPad;
    const cellSize = 8.5;
    let colIndex = 0;
    colText(String(index + 1), x, tableCols[colIndex]!.w, base, cellSize, tableColDataAlign[colIndex]!);
    x += tableCols[colIndex]!.w;
    colIndex += 1;
    desc.forEach((part, lineIndex) =>
      colText(part, x, tableCols[colIndex]!.w, base - lineIndex * descLineLead, descSize, tableColDataAlign[colIndex]!),
    );
    x += tableCols[colIndex]!.w;
    colIndex += 1;
    if (taxInvoice) {
      colText(line.itemKind?.trim() || "—", x, tableCols[colIndex]!.w, base, cellSize, tableColDataAlign[colIndex]!);
      x += tableCols[colIndex]!.w;
      colIndex += 1;
      colText(line.itemCategory?.trim() || "—", x, tableCols[colIndex]!.w, base, cellSize, tableColDataAlign[colIndex]!);
      x += tableCols[colIndex]!.w;
      colIndex += 1;
    }
    colText(line.quantity.trim(), x, tableCols[colIndex]!.w, base, cellSize, tableColDataAlign[colIndex]!);
    x += tableCols[colIndex]!.w;
    colIndex += 1;
    colText(line.unit, x, tableCols[colIndex]!.w, base, cellSize, tableColDataAlign[colIndex]!);
    x += tableCols[colIndex]!.w;
    colIndex += 1;
    if (deliveryNote) {
      colText("", x, tableCols[colIndex]!.w, base, cellSize, tableColDataAlign[colIndex]!);
    } else {
    const price = moneyLabel(totals.lineAmounts[index] ? line.unitPrice : "0");
      colText(price, x, tableCols[colIndex]!.w, base, cellSize, tableColDataAlign[colIndex]!);
      x += tableCols[colIndex]!.w;
      colIndex += 1;
    const discount = blankMoney(line.discount || "0");
      colText(discount, x, tableCols[colIndex]!.w, base, cellSize, tableColDataAlign[colIndex]!);
      x += tableCols[colIndex]!.w;
      colIndex += 1;
    const amount = moneyLabel(totals.lineAmounts[index] ?? "0.00");
      colText(amount, x, tableCols[colIndex]!.w, base, cellSize, tableColDataAlign[colIndex]!);
    }
    const rowBottom = y - rowH;
    drawTableGridLines(y, rowBottom);
    y = rowBottom;
    rule(page, y, HAIR, 0.4);
    y -= 2;
  });

  const remarkText = input.remarks?.trim() ?? "";
  const remarkWrapW = Math.max(80, CONTENT_W);
  const remarkLineCount = remarkText ? wrapInk(remarkText, 8.5, remarkWrapW).length : 0;
  const termsExtra = 0;
  const paymentPairs = paymentBlockPdf ? paymentDetailPairs() : [];
  const paymentQr = paymentBlockPdf ? promptPayQr : null;
  const paymentBlockW = paymentQr ? CONTENT_W - (PAYMENT_QR_SIZE + 16) : CONTENT_W;
  const paymentPerRow = 1;
  const paymentRemarkExtra = paymentAndRemarksReserveHeight(
    paymentPairs,
    paymentQr,
    paymentBlockW,
    paymentPerRow,
    remarkLineCount,
  );
  const totalRows = buildTotalRows();
  const totalsBlock = totalsSectionReserveHeight(totalRows);
  const SIGNATURE_RESERVE = 78;
  const paymentRemarkForFooter = deliveryNote ? 0 : paymentRemarkExtra;
  const footerBlock = totalsBlock + SIGNATURE_RESERVE + termsExtra + paymentRemarkForFooter;
  if (y - footerBlock < pageBottomMin) newPage(false, { withTableHeader: false });

  let totalY = y - (deliveryNote ? 2 : 4);
  if (!deliveryNote) {
  for (const [label, value] of totalRows) {
    const strong = label === "รวมเงินทั้งสิ้น";
    const size = strong ? 10 : 8.5;
    const baseline = totalY - size;
    if (strong) {
      const words = `(${bahtText(totals.net)})`;
      const labelX = PAGE_W - M - 168;
      const room = Math.max(80, labelX - M - 10);
      let wordSize = 9;
      while (wordSize > 7 && font.widthOfTextAtSize(words, wordSize) > room) wordSize -= 0.5;
      text(page, words, M, baseline, wordSize);
    }
    text(page, label, PAGE_W - M - 168, baseline, size, strong ? INK : MUTED);
    text(page, value, PAGE_W - M - font.widthOfTextAtSize(value, size), baseline, size);
    totalY -= strong ? 16 : 13;
  }
    y = totalY - 6 - PAYMENT_AFTER_TOTALS_GAP;
  }

  const paymentLayout =
    deliveryNote || !paymentBlockPdf
      ? { textBottom: y, blockBottom: y }
      : drawPaymentBlock(y, paymentQr);
  const remarkEnd = deliveryNote
    ? drawRemarksBlock(y)
  : drawRemarksBlock(paymentLayout.textBottom);
  const footerCursor =
    remarkText && !deliveryNote
      ? Math.min(paymentLayout.blockBottom, remarkEnd)
      : deliveryNote
        ? remarkEnd
        : paymentLayout.blockBottom;
  const contentFloorY = footerCursor;
  const signatureBlockH =
    SIGNATURE_RESERVE + (billingNote && input.billingReceivedDate?.trim() ? 12 : 0);
  const signatureSeatY = pageBottomMin + signatureBlockH;
  const snugSignatureY = contentFloorY - 10;
  let signTopY = snugSignatureY >= signatureSeatY ? signatureSeatY : snugSignatureY;
  if (signTopY - signatureBlockH < pageBottomMin) {
    newPage(false, { withTableHeader: false });
    signTopY = signatureSeatY;
  }
  y = signTopY;
  const signW = CONTENT_W / footerSlots.length;
  footerSlots.forEach((slot, index) => {
    const x = M + signW * index;
    const label = slot.label.trim() || " ";
    const labelW = font.widthOfTextAtSize(label, 8.5);
    text(page, label, x + (signW - labelW) / 2, y, 8.5, MUTED);
    if (billingNote && index === 0 && input.billingReceivedDate?.trim()) {
      const recv = `วันที่รับเอกสาร ${formatDisplayDate(input.billingReceivedDate)}`;
      const recvW = font.widthOfTextAtSize(recv, 7);
      text(page, recv, x + (signW - recvW) / 2, y - 12, 7, MUTED);
    }
    const lineY = y - 42;
    page.drawLine({
      start: { x: x + 18, y: lineY },
      end: { x: x + signW - 18, y: lineY },
      thickness: 0.6,
      color: HAIR,
    });
    const raster = slotSignatures[index];
    if (raster) {
      const pad = 22;
      const maxW = signW - pad * 2;
      const maxH = 36;
      const scale = Math.min(maxW / raster.width, maxH / raster.height);
      const w = raster.width * scale;
      const h = raster.height * scale;
      page.drawImage(raster, {
        x: x + (signW - w) / 2,
        y: lineY + 3,
        width: w,
        height: h,
      });
    }
    const name = slot.name.trim();
    if (name) {
      text(page, name, x + (signW - font.widthOfTextAtSize(name, 8)) / 2, lineY - 14, 8);
    }
    const signPad = 18;
    const innerW = signW - signPad * 2;
    const dateBaseline = lineY - 28;
    const signedRaw = slot.signedDate?.trim() ?? "";
    const filledLabel = signatureDateFilledLabel(signedRaw);
    if (filledLabel) {
      const filledSize = 9;
      const filledW = measureWidthAt(filledLabel, filledSize);
      text(page, filledLabel, x + signPad + (innerW - filledW) / 2, dateBaseline, filledSize, MUTED);
    } else {
      const dateSize = 7.5;
      const slash = "/";
      const slashW = measureWidthAt(slash, dateSize);
      const segW = (innerW - 2 * slashW) / 3;
      const parts: [string, string, string] = ["", "", ""];
      let cursorX = x + signPad;
      const measureDate = (segment: string) => measureWidthAt(segment, dateSize);
      for (let seg = 0; seg < 3; seg++) {
        const ink = signatureDateSegmentInk(parts[seg] ?? "", segW, measureDate);
        text(page, ink, cursorX, dateBaseline, dateSize, MUTED);
        cursorX += segW;
        if (seg < 2) {
          text(page, slash, cursorX, dateBaseline, dateSize, MUTED);
          cursorX += slashW;
        }
      }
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
  fontBytes ??= fetch("/fonts/Sarabun-Regular.ttf")
    .then(async (response) => {
      if (!response.ok) throw new Error("font");
      return new Uint8Array(await response.arrayBuffer());
    })
    .catch((error) => {
      fontBytes = null;
      throw error;
    });
  return fontBytes;
}
