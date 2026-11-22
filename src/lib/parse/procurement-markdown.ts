import { EMPTY_FACTS, readDocumentFacts, splitProductSpec, peelSku, type DocumentFacts } from "@/lib/parse/document-facts";
import { parseMarkdownTables } from "@/lib/parse/markdown-tables";
import { parseTabular } from "@/lib/parse/tabular";
import { parseVisionBlockQuotation } from "@/lib/parse/vision-block-quote";
import type { DraftLine, DraftPayment } from "@/types/procurement";

export type ProcurementMeta = {
  supplierName: string;
  docNumber: string;
  docDate: string;
  statedTotal: string;
  docType: "quote" | "bill";
} & DocumentFacts;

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
  if (lines.length === 0) warnings.push("ไม่พบรายการแบบบรรทัดเลข");
  return { lines, warnings };
}

function lineAmount(quantity: string, unitPrice: string): string {
  const qty = Number.parseFloat(quantity);
  const price = Number.parseFloat(unitPrice);
  if (!Number.isFinite(qty) || !Number.isFinite(price) || qty <= 0 || price <= 0) return "0";
  return (Math.round(qty * price * 100) / 100).toFixed(2);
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
    const name = (cells[1] ?? "").trim();
    if (!name || /รายละเอียด|เลขประจำ|โทร\.|ลูกค้า|ภาษี/.test(name)) continue;
    const numbers = cells.slice(2).map((cell) => cleanMoney(cell)).filter((cell) => Number.parseFloat(cell) > 0);
    const quantity = numbers.find((cell) => Number.parseFloat(cell) < 1000 && !cell.includes(".")) ?? numbers[0] ?? "1";
    const unitPrice = [...numbers].reverse().find((cell) => cell !== quantity) ?? numbers.at(-1) ?? "0";
    const amount = lineAmount(quantity, unitPrice);
    if (amount === "0") continue;
    lines.push({
      rowId: `pipe-${lines.length + 1}`,
      name,
      quantity,
      unit: "ชิ้น",
      amount,
      unitPrice,
      freeQuantity: "0",
      isFreeGift: false,
    });
  }
  return { lines, warnings: lines.length ? [] : ["ไม่พบแถวรายการแบบตารางไทย"] };
}

function toIsoDate(value: string): string {
  const match = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return value;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function extractProcurementMeta(markdown: string): ProcurementMeta {
  const supplierName =
    markdown.match(/^##\s*ในนาม\s+(.+)$/m)?.[1]?.trim().replace(/\s+/g, " ") ??
    markdown.match(/\*\*Seller\s*:\s*([^*\n]+)/i)?.[1]?.trim().replace(/\s+/g, " ") ??
    markdown.match(/หจก\.\s*[^\n|]{2,60}/)?.[0]?.trim() ??
    "";

  const docNumber =
    markdown.match(/Doc\.?\s*No\.?\s*:\*?\*?\s*([A-Z0-9-]+)/i)?.[1] ??
    markdown.match(/\b(QT|QO|QUO|INV)-?[0-9]{6,}\b/i)?.[0]?.replace(/\s+/g, "") ??
    "";

  const docDate = toIsoDate(
    markdown.match(/Issue Date\s*:\*?\*?\s*([\d/.-]+)/i)?.[1] ??
      markdown.match(/\b(\d{2}\/\d{2}\/\d{4})\b/)?.[1] ??
      "",
  );

  const bahtTotals = [...markdown.matchAll(/([\d,]+\.\d{2})\s*บาท/g)].map((match) => match[1] ?? "0");
  const statedTotal =
    markdown.match(/Total Amount\s*([\d,]+\.\d{2})/i)?.[1] ??
    markdown.match(/Payment Amount\s*([\d,]+\.\d{2})/i)?.[1] ??
    bahtTotals.at(-1) ??
    "0";

  const docType = /ใบเสนอราคา|quotation/i.test(markdown) ? "quote" : "bill";

  return {
    ...EMPTY_FACTS,
    supplierName,
    docNumber,
    docDate,
    statedTotal: cleanMoney(statedTotal),
    docType,
  };
}

function finishParse(
  markdown: string,
  lines: DraftLine[],
  meta: ProcurementMeta,
  warnings: string[],
): { lines: DraftLine[]; warnings: string[]; meta: ProcurementMeta; payments: DraftPayment[] } {
  const { facts, payments } = readDocumentFacts(markdown, meta.docDate, meta.supplierName);
  const filledFacts = Object.fromEntries(Object.entries(facts).filter(([, value]) => value.trim() !== ""));
  return {
    lines: lines.map((line) => {
      const named = splitProductSpec(line.name);
      const peeled = peelSku(named.name, line.sku);
      return {
        ...line,
        name: peeled.name,
        sku: peeled.sku,
        spec: line.spec || named.spec,
      };
    }),
    warnings,
    payments,
    meta: { ...meta, ...filledFacts },
  };
}

export function parseProcurementMarkdown(markdown: string): {
  lines: DraftLine[];
  warnings: string[];
  meta: ProcurementMeta;
  payments: DraftPayment[];
} {
  const warnings: string[] = [];
  let meta = extractProcurementMeta(markdown);

  const visionBlock = parseVisionBlockQuotation(markdown);
  if (visionBlock.lines.length > 0) {
    meta = { ...meta, ...visionBlock.meta, supplierName: visionBlock.meta.supplierName || meta.supplierName, docNumber: visionBlock.meta.docNumber || meta.docNumber, statedTotal: visionBlock.meta.statedTotal || meta.statedTotal };
    return finishParse(markdown, visionBlock.lines, meta, []);
  }

  const numbered = parseLooseNumberedRows(markdown);
  if (numbered.lines.length > 0) {
    return finishParse(markdown, numbered.lines, meta, [...numbered.warnings]);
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

  warnings.push("แปลงเอกสารแล้วแต่จับรายการราคาไม่ได้ — กรอกมือได้");
  return finishParse(markdown, [], meta, warnings);
}