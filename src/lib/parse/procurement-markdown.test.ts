import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { toMarkdownBytes, formatFromPath } from "@firecrawl/anydoc";
import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";

const qoPath =
  "c:/Users/chach/.cursor/projects/c-Projects-Lnwcost/attachments/258a33dc-2992-4c98-b388-22f4da4bd161/QO-20261100016_4_ENGINEERING.pdf";
const qtPath =
  "c:/Users/chach/.cursor/projects/c-Projects-Lnwcost/attachments/258a33dc-2992-4c98-b388-22f4da4bd161/___.____________________QT2026110059_______________.pdf";

describe("parseProcurementMarkdown", () => {
  it("reads Swift quotation lines and seller metadata", async () => {
    const md = await toMarkdownBytes(readFileSync(qoPath), formatFromPath(qoPath));
    const parsed = parseProcurementMarkdown(md);
    expect(parsed.meta.supplierName.toLowerCase()).toContain("swift");
    expect(parsed.meta.docNumber).toBe("QO-20261100016");
    expect(parsed.lines.map((line) => line.amount)).toEqual(["4690.00", "6860.00"]);
    expect(parsed.meta.statedTotal).toBe("12358.50");
    expect(parsed.lines[0]?.name).toContain("ESD RUBBER MAT");
  });

  it("reads Thai pipe rows from engineering quote", async () => {
    const md = await toMarkdownBytes(readFileSync(qtPath), formatFromPath(qtPath));
    const parsed = parseProcurementMarkdown(md);
    expect(parsed.meta.supplierName).toContain("สหรุ่งเรือง");
    expect(parsed.meta.docNumber).toBe("QT2026110059");
    expect(parsed.meta.statedTotal).toBe("9630.00");
    expect(parsed.lines).toHaveLength(5);
    expect(parsed.lines[0]).toMatchObject({ name: expect.stringMatching(/Shaft/i), quantity: "2", amount: "2600.00" });
    expect(parsed.lines.map((line) => line.amount)).toEqual(["2600.00", "2300.00", "1900.00", "1300.00", "900.00"]);
  });
});