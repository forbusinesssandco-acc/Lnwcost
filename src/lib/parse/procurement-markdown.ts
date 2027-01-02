import { normalizeFlexibleDate } from "@/lib/dates";
import {
  EMPTY_FACTS,
  extractEnglishSupplierName,
  extractInterleavedSellerName,
  extractLabeledVendorName,
  extractQuoteHeaderSeller,
  repairThaiQuoteOcr,
  readDocumentFacts,
  splitProductSpec,
  normalizeThaiPartyOcr,
  peelSku,
  stripProductLineNoise,
  thaiLongDate,
  vendorMarkdownSlice,
  type DocumentFacts,
} from "@/lib/parse/document-facts";
import { parseMarkdownTables } from "@/lib/parse/markdown-tables";
import { parseTabular } from "@/lib/parse/tabular";
import { parseVisionBlockQuotation } from "@/lib/parse/vision-block-quote";
import type { ListedPartyOffice } from "@/lib/party-branch";
import type { DraftLine, DraftPayment, VatMode } from "@/types/procurement";
import { inferVatModeFromMarkdown } from "@/lib/parse/vat-mode";
import { parseEnglishInlinePdfQuoteRows, parseEnglishStackedQuoteLines } from "@/lib/parse/english-quote-stack";
import { parseThaiInlineQuoteRows } from "@/lib/parse/thai-inline-quote";
import { parseThaiStackedQuoteRows } from "@/lib/parse/thai-stacked-quote";

export type ProcurementMeta = {
  supplierName: string;
  docNumber: string;
  docDate: string;
  statedTotal: string;
  docType: "quote" | "bill";
  vatMode: VatMode;
  billDiscount: string;
} & DocumentFacts & { termsNote: string; sellerListedOffices?: ListedPartyOffice[] };

function cleanMoney(value: string): string {
  return value.trim().replace(/,/g, "").replace(/[^\d.]/g, "") || "0";
}

function parseTableRowsFromMarkdown(markdown: string): string[][] {
  const rows: string[][] = [];
  for (const raw of markdown.split(/\r?\n/)) {
    const trimmed = raw.trim();
    if (!trimmed.startsWith("|")) continue;
    const inner = trimmed.replace(/^\|/, "").replace(/\|$/, "");
    if (/^[\s\-:|]+$/.test(inner)) continue;
    const cells = trimmed
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim().replace(/\\\|/g, "|"));
    if (cells.length > 0) rows.push(cells);
  }
  return rows;
}

function parseLooseNumberedRows(markdown: string): { lines: DraftLine[]; warnings: string[] } {
  const lines: DraftLine[] = [];
  const warnings: string[] = [];
  for (const raw of markdown.split(/\r?\n/)) {
    const trimmed = raw.trim();
    const bold = trimmed.match(
      /^(\d+)\.\s+\*\*(.+?)\*\*(?:\s*\(([^)]+)\))?\s+([\d.,]+)\s+([\d.,]+)\s+([\d.,]+)\s+(\d+)%\s+([\d.,]+)(?:\s+(.+))?$/,
    );
    const plain = bold
      ? null
      : trimmed.match(/^(\d+)\.\s+(.+?)\s+([\d.,]+)\s+([\d.,]+)\s+([\d.,]+)\s+(\d+)%\s+([\d.,]+)\s*$/);
    const loose = bold ?? plain;
    if (!loose) continue;
    lines.push({
      rowId: `quote-${lines.length + 1}`,
      name: loose[2]!.trim(),
      sku: bold ? (bold[3] ?? "").trim() : "",
      quantity: cleanMoney((bold ? bold[4] : plain?.[3])!),
      unit: "ชิ้น",
      unitPrice: cleanMoney((bold ? bold[5] : plain?.[4])!),
      lineDiscount: cleanMoney((bold ? bold[6] : plain?.[5])!),
      vatRate: (bold ? bold[7] : plain?.[6]) ?? "",
      amount: cleanMoney((bold ? bold[8] : plain?.[7])!),
      spec: bold ? (bold[9] ?? "").trim() : "",
      freeQuantity: "0",
      isFreeGift: false,
    });
  }
  if (lines.length === 0) warnings.push("ไม่พบรายการแบบเลขนำ");
  return { lines, warnings };
}

function lineAmount(quantity: string, unitPrice: string): string {
  const qty = Number.parseFloat(quantity);
  const price = Number.parseFloat(unitPrice);
  if (!Number.isFinite(qty) || !Number.isFinite(price) || qty <= 0 || price <= 0) return "0";
  return (Math.round(qty * price * 100) / 100).toFixed(2);
}

function moneyTokens(cell: string): string[] {
  return [...cell.matchAll(/\d[\d,]*\.\d{2}/g)].map((match) => cleanMoney(match[0] ?? ""));
}

function wholeQty(cell: string): string | null {
  const trimmed = cell.trim().replace(/,/g, "");
  if (!/^\d+(?:\.\d+)?$/.test(trimmed)) return null;
  if (trimmed.includes(".")) return null;
  return trimmed;
}

function parseIndexedPipeRows(markdown: string): { lines: DraftLine[]; warnings: string[] } {
  const lines: DraftLine[] = [];
  for (const raw of markdown.split(/\r?\n/)) {
    const trimmed = raw.trim();
    if (!trimmed.startsWith("|")) continue;
    const cells = trimmed
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim())
      .filter((cell) => cell.length > 0);
    if (cells.length < 3) continue;
    if (!/^\d+$/.test(cells[0] ?? "")) continue;
    const skuCell = (cells[1] ?? "").trim();
    const prose = cells
      .slice(1)
      .map((cell) => cell.trim())
      .filter((cell) => cell.length > 8 && moneyTokens(cell).length === 0 && !wholeQty(cell))
      .sort((a, b) => b.length - a.length)[0];
    const name = prose && prose.length > skuCell.length ? prose : skuCell;
    if (!name || (name.length < 24 && /รายละเอียด|เลขประจำตัว|โทร\.|^ลูกค้า|^ภาษี/.test(name))) continue;
    const moneys = cells.slice(2).flatMap(moneyTokens);
    if (moneys.length === 0) continue;
    const quantity = cells.slice(2).map(wholeQty).find((qty) => qty && Number(qty) > 0 && Number(qty) < 100000) ?? "1";
    const unitWord = cells.slice(2).map((cell) => cell.trim()).find((cell) => /^(เครื่อง|ชุด|งาน|สัญญา|รายการ|ชิ้น|หน่วย|อัน|กล่อง|ตัว|เมตร)$/.test(cell))
      ?? cells.slice(2).join(" ").match(/(เครื่อง|ชุด|งาน|สัญญา|รายการ|ชิ้น|หน่วย|อัน|กล่อง|ตัว|เมตร)/)?.[1]
      ?? "ชิ้น";
    const amount = moneys.length >= 2 ? moneys.at(-1)! : lineAmount(quantity, moneys[0] ?? "0");
    const unitPrice = moneys.length >= 2 ? moneys.at(-2)! : moneys[0] ?? "0";
    if (amount === "0") continue;
    lines.push({
      rowId: `pipe-${lines.length + 1}`,
      name,
      sku: name === skuCell ? "" : skuCell,
      quantity,
      unit: unitWord,
      amount,
      unitPrice,
      freeQuantity: "0",
      isFreeGift: false,
    });
  }
  return { lines, warnings: lines.length ? [] : ["ไม่พบแถวตารางไทย"] };
}

function toIsoDate(value: string): string {
  return normalizeFlexibleDate(value);
}

export function extractProcurementMeta(markdown: string): ProcurementMeta {
  markdown = repairThaiQuoteOcr(markdown);
  const vendorMd = vendorMarkdownSlice(markdown);
  const headerSupplier =
    vendorMd.match(/^#{1,4}\s*((?:บริษัท|หจก\.)\s+.+)$/m)?.[1]?.trim() ??
    markdown.match(/^#{1,4}\s*(บริษัท\s+.+)$/m)?.[1]?.trim().replace(/\s+/g, " ") ??
    markdown.match(/^##\s*ในนาม\s+(.+)$/m)?.[1]?.trim().replace(/\s+/g, " ") ??
    markdown.match(/\*\*Seller\s*:\s*([^*\n]+)/i)?.[1]?.trim().replace(/\s+/g, " ") ??
    markdown.match(/หจก\.\s*[^\n|]{2,60}/)?.[0]?.trim() ??
    "";

  const docNumberRaw =
    markdown.match(/เลขที่\s*[:：]\s*([A-Z0-9]+(?:\s*-\s*[A-Z0-9]+)+)/i)?.[1] ??
    markdown.match(/เล[ขะ]ที\S*\s*([A-Z]?\d{2,}\/\d{2,})/i)?.[1] ??
    markdown.match(/\*{0,2}\s*เลขที\S*\s*(\d{2}\/\d{4}-\d{2,4})/i)?.[1]?.replace("/", "") ??
    markdown.match(/(OMT-\d{6})/i)?.[1] ??
    markdown.match(/Ref\s*No\.?\s*[:：]?\s*\n?\s*([A-Z0-9][A-Z0-9-]+)/i)?.[1] ??
    markdown.match(/Doc\.?\s*No\.?\s*:\*?\*?\s*([A-Z0-9-]+)/i)?.[1] ??
    markdown.match(/\b([A-Z]{2,6}-(?:QUO|QT|QO|INV)[-/][0-9]{4,}[-/][0-9]+)\b/i)?.[1] ??
    markdown.match(/\b(QT|QO|QUO|INV|OMT)-?[0-9]{4,}\b/i)?.[0];
  const docNumber = docNumberRaw?.trim().replace(/\s+/g, "") ?? "";

  const docDate = toIsoDate(
    markdown.match(/Issue Date\s*:\*?\*?\s*([\d/.-]+)/i)?.[1] ??
      markdown.match(/\b(\d{1,2}-[A-Za-z]+-\d{4})\b/)?.[1] ??
      markdown.match(/\b(\d{2}\/\d{2}\/\d{4})\b/)?.[1] ??
      "",
  ) || thaiLongDate(markdown.match(/วันที่เสนอราคา:\s*(\d{1,2}\s+[ก-๙]+\s+\d{4})/)?.[1] ?? "")
    || thaiLongDate(markdown.match(/วันที่\s*(\d{1,2}\s+[ก-๙]+\s+\d{4})/)?.[1] ?? "");

  const footerThb = [...markdown.matchAll(/\bTHB\s*([\d,]+\.\d{2})/gi)].map((m) => m[1] ?? "0");
  const grandAfterLabels =
    /quotation/i.test(markdown) && /\bTHB\s*[\d,]+\.\d{2}/i.test(markdown)
      ? (() => {
          const tail = markdown.slice(Math.max(0, markdown.search(/\b(?:Sub Total|VAT|Total)\b/i)));
          return [...tail.matchAll(/\bTHB\s*([\d,]+\.\d{2})/gi)].map((m) => m[1] ?? "").at(-1) ?? "";
        })()
      : "";
  const bahtTotals = [...markdown.matchAll(/([\d,]+\.\d{2})\s*บาท/g)].map((match) => match[1] ?? "0");
  const thaiQuotedGrand =
    /งวด|Sub Total\s*\/รวมเงิน/i.test(markdown)
      ? (markdown.match(/Net\s*Total[^\d]{0,60}([\d,]+\.\d{2})/i)?.[1]
        ?? markdown.match(/รวมเงินทั้งสิ[้ิ][^\d]{0,40}([\d,]+\.\d{2})/)?.[1])
      : undefined;
  const statedTotal =
    thaiQuotedGrand
    ?? markdown.match(/จำนวนเงินรวม[^\d]{0,20}([\d,]+\.\d{2})/)?.[1] ??
    markdown.match(/รวมทั้งสิ้น\s*([\d,]+\.\d{2})/)?.[1] ??
    markdown.match(/รวมทั้งส[ิ้ั]*น\s*\n?\s*([\d,]+\.\d{2})/)?.[1] ??
    (grandAfterLabels || undefined) ??
    markdown.match(/Total Amount\s*([\d,]+\.\d{2})/i)?.[1] ??
    markdown.match(/Payment Amount\s*([\d,]+\.\d{2})/i)?.[1] ??
    footerThb.at(-1) ??
    bahtTotals.at(-1) ??
    "0";

  const docType = /ใบเสนอราคา|quotation/i.test(markdown) ? "quote" : "bill";

  const labeledVendor = extractLabeledVendorName(markdown);
  const docNumberTrim = docNumberRaw?.trim().replace(/\s+/g, "") ?? "";
  const purchaseOrder =
    /ใบสั่งซื้อ|ใบสั่งของ|purchase\s*order/i.test(markdown) ||
    /^PO[\d-]+$/i.test(docNumberTrim) ||
    /(?:เลขที|เลขที่)\s*[:：]?\s*PO[\d-]+/i.test(markdown);
  const interleavedSeller = extractInterleavedSellerName(markdown);
  const englishSupplier = extractEnglishSupplierName(markdown);
  const headerSeller = extractQuoteHeaderSeller(markdown);
  let supplierName = interleavedSeller || englishSupplier || headerSeller || headerSupplier;
  if (labeledVendor) {
    if (purchaseOrder || !headerSupplier || labeledVendor !== headerSupplier) supplierName = labeledVendor;
  } else if (purchaseOrder && headerSupplier && supplierName) {
    const fold = (value: string) =>
      value
        .replace(/\s+/g, "")
        .toLowerCase()
        .replace(/บริษัท|จำกัด|ห้างหุ้นส่วน/g, "");
    if (fold(supplierName) === fold(headerSupplier)) supplierName = "";
  }

  let total = cleanMoney(statedTotal);
  if (total === "0") {
    const tokens = [...markdown.matchAll(/\d[\d,]*\.\d{2}/g)].map((match) => cleanMoney(match[0] ?? ""));
    if (tokens.length > 0) total = tokens.at(-1)!;
  }

  return {
    ...EMPTY_FACTS,
    supplierName: /[ก-๙]/.test(supplierName) ? normalizeThaiPartyOcr(supplierName) : supplierName.replace(/\s+/g, " ").trim(),
    docNumber,
    docDate,
    statedTotal: total,
    docType,
    vatMode: "exclusive",
    termsNote: "",
    billDiscount: "0",
  };
}

function finishParse(
  markdown: string,
  lines: DraftLine[],
  meta: ProcurementMeta,
  warnings: string[],
): { lines: DraftLine[]; warnings: string[]; meta: ProcurementMeta; payments: DraftPayment[] } {
  const { facts, payments, termsNote, listedSellerOffices } = readDocumentFacts(markdown, meta.docDate, meta.supplierName);
  const filledFacts = Object.fromEntries(Object.entries(facts).filter(([, value]) => value.trim() !== ""));
  const listedOffices = listedSellerOffices.length > 1 ? listedSellerOffices : undefined;
  const cleanedLines = lines.map((line) => {
    const named = splitProductSpec(stripProductLineNoise(repairThaiQuoteOcr(line.name)));
    const peeled = peelSku(named.name, line.sku);
    return {
      ...line,
      name: peeled.name,
      sku: peeled.sku,
      spec: line.spec || named.spec,
    };
  });
  const lineAmounts = cleanedLines.map((line) => Number.parseFloat(line.amount || "0")).filter(Number.isFinite);
  const stated = Number.parseFloat(meta.statedTotal || "0");
  const billDiscount =
    markdown.match(/ส่วนลด[^\n]{0,80}?(-?[\d,]+\.\d{2})/)?.[1]?.replace(/,/g, "").replace(/^-/, "") ||
    markdown.match(/ส่วนลด[\s\S]{0,120}?(-?[\d,]+\.\d{2})/)?.[1]?.replace(/,/g, "").replace(/^-/, "") ||
    meta.billDiscount ||
    "0";
  const vatMode = inferVatModeFromMarkdown(markdown, lineAmounts, stated, Number.parseFloat(billDiscount) || 0);
  return {
    lines: cleanedLines,
    warnings,
    payments,
    meta: {
      ...meta,
      ...filledFacts,
      termsNote: termsNote || meta.termsNote,
      vatMode,
      billDiscount,
      sellerListedOffices: listedOffices,
    },
  };
}

export function parseProcurementMarkdown(markdown: string): {
  lines: DraftLine[];
  warnings: string[];
  meta: ProcurementMeta;
  payments: DraftPayment[];
} {
  const warnings: string[] = [];
  markdown = repairThaiQuoteOcr(markdown);
  let meta = extractProcurementMeta(markdown);

  const inlineThaiEarly = parseThaiInlineQuoteRows(markdown);
  const visionBlock = parseVisionBlockQuotation(markdown);
  const visionLineLooksLikeHeader = visionBlock.lines.some((line) =>
    /CUSTOMER|Quote\s*Number|Quote\s*Date|Payment\s*trem|Validity\s*:/i.test(line.name),
  );
  if (visionBlock.lines.length > 0) {
    const metaStated = meta.statedTotal;
    meta = {
      ...meta,
      ...visionBlock.meta,
      supplierName: visionBlock.meta.supplierName || meta.supplierName,
      docNumber: visionBlock.meta.docNumber || meta.docNumber,
      statedTotal:
        metaStated !== "0" && Number.parseFloat(metaStated) > Number.parseFloat(visionBlock.meta.statedTotal || "0")
          ? metaStated
          : visionBlock.meta.statedTotal || meta.statedTotal,
    };
    if (
      inlineThaiEarly.lines.length > 0
      && (inlineThaiEarly.lines.length > visionBlock.lines.length || visionLineLooksLikeHeader)
    ) {
      return finishParse(markdown, inlineThaiEarly.lines, meta, [...inlineThaiEarly.warnings]);
    }
    return finishParse(markdown, visionBlock.lines, meta, []);
  }

  const englishInline = parseEnglishInlinePdfQuoteRows(markdown);
  if (englishInline.length > 0) {
    if (inlineThaiEarly.lines.length >= englishInline.length) {
      return finishParse(markdown, inlineThaiEarly.lines, meta, [...inlineThaiEarly.warnings]);
    }
    return finishParse(markdown, englishInline, meta, []);
  }

  const englishStack = parseEnglishStackedQuoteLines(markdown);
  if (englishStack.length > 0) {
    if (inlineThaiEarly.lines.length > englishStack.length) {
      return finishParse(markdown, inlineThaiEarly.lines, meta, [...inlineThaiEarly.warnings]);
    }
    return finishParse(markdown, englishStack, meta, []);
  }

  const numbered = parseLooseNumberedRows(markdown);
  if (numbered.lines.length > 0) {
    return finishParse(markdown, numbered.lines, meta, [...numbered.warnings]);
  }

  const inlineThai = parseThaiInlineQuoteRows(markdown);
  if (inlineThai.lines.length > 0) {
    return finishParse(markdown, inlineThai.lines, meta, [...inlineThai.warnings]);
  }

  const stackedThai = parseThaiStackedQuoteRows(markdown);
  if (stackedThai.lines.length > 0) {
    return finishParse(markdown, stackedThai.lines, meta, [...stackedThai.warnings]);
  }

  const pipeRows = parseIndexedPipeRows(markdown);
  if (pipeRows.lines.length > 0) {
    return finishParse(markdown, pipeRows.lines, meta, pipeRows.warnings);
  }

  const table = parseMarkdownTables(markdown);
  if (table.lines.length > 0) {
    return finishParse(markdown, table.lines, meta, [...table.warnings]);
  }

  const rawRows = parseTableRowsFromMarkdown(markdown);
  const tabular = parseTabular(rawRows);
  if (tabular.lines.length > 0) {
    return finishParse(markdown, tabular.lines, meta, tabular.warnings);
  }

  warnings.push("แปลงแล้วแต่จับรายการไม่ได้ กรอกเองได้");
  return finishParse(markdown, [], meta, warnings);
}

/** PDF รวมหลายใบออกเอง (ใบกำกับ + ใบวางบิล + ใบเสร็จ) ในชั้นข้อความเดียว */
export function splitThaiIssuedDocMarkdown(markdown: string): string[] {
  const marker =
    /\n(?=บริษัท[^\n]{0,160}(?:ใบกำกับ|ใบวางบิล|ใบเสร็จ|Tax Invoice|Billing Note|Receipt))/i;
  const parts = markdown
    .split(marker)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length > 1 ? parts : [markdown];
}

/** A comparison file often stacks one quotation per company under its own heading. */
export function splitQuotationMarkdown(markdown: string): string[] {
  const lines = markdown.split(/\r?\n/);
  const starts: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (/^#{1,4}\s+บริษัท\s+\S/.test(lines[i]!.trim())) starts.push(i);
  }
  if (starts.length < 2) return [markdown];

  const sections: string[] = [];
  for (let i = 0; i < starts.length; i++) {
    const from = i === 0 ? 0 : starts[i]!;
    const to = starts[i + 1] ?? lines.length;
    const chunk = lines.slice(from, to).join("\n").trim();
    if (chunk) sections.push(chunk);
  }
  return sections.length > 1 ? sections : [markdown];
}

export function parseProcurementDocuments(markdown: string): ReturnType<typeof parseProcurementMarkdown>[] {
  const sections = splitQuotationMarkdown(markdown).flatMap((section) => splitThaiIssuedDocMarkdown(section));
  return sections.map((section) => parseProcurementMarkdown(section));
}