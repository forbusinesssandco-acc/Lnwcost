import { readFileSync, writeFileSync } from "node:fs";
import { parseProcurementMarkdown } from "./src/lib/parse/procurement-markdown.ts";
import { ingestProcurementOcrText } from "./src/lib/ocr/browser-ocr.ts";
import { emptyDraft } from "./src/lib/draft.ts";
const text = readFileSync("C:/Users/chach/AppData/Local/Temp/paddle-doc.txt", "utf8");
const p = parseProcurementMarkdown(text);
console.log("lines", p.lines.length, "total", p.meta.statedTotal, "supplier", p.meta.supplierName?.slice(0,40));
p.lines.forEach((l,i) => console.log(i+1, l.name.slice(0,50), l.amount));
