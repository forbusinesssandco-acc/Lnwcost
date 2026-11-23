export type PlacedWord = {
  text: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function rowCenter(word: PlacedWord): number {
  return (word.minY + word.maxY) / 2;
}

export function clusterWordRows(words: PlacedWord[]): PlacedWord[][] {
  const height = median(words.map((word) => word.maxY - word.minY)) || 12;
  const sorted = [...words].sort((a, b) => rowCenter(a) - rowCenter(b) || a.minX - b.minX);
  const rows: PlacedWord[][] = [];
  for (const word of sorted) {
    const last = rows[rows.length - 1];
    if (last) {
      const center = last.reduce((sum, item) => sum + rowCenter(item), 0) / last.length;
      if (Math.abs(rowCenter(word) - center) <= height * 0.6) {
        last.push(word);
        continue;
      }
    }
    rows.push([word]);
  }
  return rows;
}

function cellsOf(row: PlacedWord[], gap: number): { text: string; anchor: number }[] {
  const sorted = [...row].sort((a, b) => a.minX - b.minX);
  const groups: PlacedWord[][] = [];
  for (const word of sorted) {
    const current = groups[groups.length - 1];
    const prev = current?.[current.length - 1];
    if (!current || !prev || word.minX - prev.maxX > gap) groups.push([word]);
    else current.push(word);
  }
  return groups.map((group) => ({
    text: group.map((word) => word.text).join(" "),
    anchor: Math.min(...group.map((word) => word.minX)),
  }));
}

function alignRows(rows: { text: string; anchor: number }[][]): string[][] {
  const template = rows.reduce((best, row) => (row.length > best.length ? row : best), rows[0] ?? []);
  return rows.map((row) => {
    const out = Array<string>(template.length).fill("");
    for (const cell of row) {
      let column = 0;
      let distance = Number.POSITIVE_INFINITY;
      template.forEach((anchor, index) => {
        const delta = Math.abs(cell.anchor - anchor.anchor);
        if (delta < distance) {
          distance = delta;
          column = index;
        }
      });
      out[column] = out[column] ? `${out[column]} ${cell.text}` : cell.text;
    }
    return out;
  });
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
}

/** Rebuild a priced table in the same pipe shape file uploads already parse. */
export function markdownTableFromWords(words: PlacedWord[]): string {
  if (words.length < 4) return "";
  const height = median(words.map((word) => word.maxY - word.minY)) || 12;
  const gap = Math.max(height * 1.35, 8);
  const rows = clusterWordRows(words);
  const priced = rows.map((row) => row.some((word) => /\d[\d,]*\.\d{2}/.test(word.text)));
  const first = priced.indexOf(true);
  const last = priced.lastIndexOf(true);
  if (first < 0) return "";
  const from = first > 0 && cellsOf(rows[first - 1] ?? [], gap).length >= 2 ? first - 1 : first;
  const band = rows.slice(from, last + 1).map((row) => cellsOf(row, gap)).filter((row) => row.length > 0);
  if (band.length < 2) return "";
  const aligned = alignRows(band);
  const width = Math.max(...aligned.map((row) => row.length));
  if (width < 3) return "";
  if (!aligned.some((row) => row.some((cell) => /\d[\d,]*\.\d{2}/.test(cell)))) return "";
  const lines = aligned.map((row) => {
    const cells = [...row];
    while (cells.length < width) cells.push("");
    return `| ${cells.map(escapeCell).join(" | ")} |`;
  });
  const rule = `| ${Array.from({ length: width }, () => "---").join(" | ")} |`;
  return [lines[0], rule, ...lines.slice(1)].join("\n");
}
