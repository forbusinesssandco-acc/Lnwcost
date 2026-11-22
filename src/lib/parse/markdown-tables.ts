import { parseTabular } from "@/lib/parse/tabular";
import type { DraftLine } from "@/types/procurement";

function parseTableBlock(lines: string[]): string[][] {
  const rows: string[][] = [];
  for (const line of lines) {
    const trimmed = line.trim();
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

function collectTables(markdown: string): string[][][] {
  const tables: string[][][] = [];
  const lines = markdown.split(/\r?\n/);
  let block: string[] = [];
  let inTable = false;

  const flush = () => {
    if (block.length > 0) {
      const parsed = parseTableBlock(block);
      if (parsed.length > 0) tables.push(parsed);
    }
    block = [];
    inTable = false;
  };

  for (const line of lines) {
    if (line.trim().startsWith("|")) {
      inTable = true;
      block.push(line);
    } else if (inTable) {
      flush();
    }
  }
  flush();
  return tables;
}

export function parseMarkdownTables(markdown: string): { lines: DraftLine[]; warnings: string[] } {
  const tables = collectTables(markdown);
  if (tables.length === 0) {
    return { lines: [], warnings: ["ไม่พบตารางในเอกสาร — กรอกรายการเองได้"] };
  }

  const ranked = [...tables].sort((a, b) => b.length - a.length);
  const merged: DraftLine[] = [];
  const warnings: string[] = [];

  for (const table of ranked) {
    const parsed = parseTabular(table);
    if (parsed.lines.length > 0) {
      merged.push(
        ...parsed.lines.map((line, index) => ({
          ...line,
          rowId: `md-${merged.length + index + 1}`,
        })),
      );
      warnings.push(...parsed.warnings);
      break;
    }
  }

  if (merged.length === 0) warnings.push("อ่านตารางจากเอกสารไม่ได้ — กรอกรายการเองได้");
  return { lines: merged, warnings: [...new Set(warnings)] };
}