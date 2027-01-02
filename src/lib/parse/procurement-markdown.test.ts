import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { toMarkdownBytes, formatFromPath } from "@firecrawl/anydoc";
import { parseProcurementDocuments, parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";
import { pdfLayoutPlainText } from "@/lib/pdf/layout-text";

const qoPath =
  "c:/Users/chach/.cursor/projects/c-Projects-Lnwcost/attachments/258a33dc-2992-4c98-b388-22f4da4bd161/QO-20261100016_4_ENGINEERING.pdf";
const qtPath =
  "c:/Users/chach/.cursor/projects/c-Projects-Lnwcost/attachments/258a33dc-2992-4c98-b388-22f4da4bd161/___.____________________QT2026110059_______________.pdf";
const po691Path =
  "C:/Users/chach/.cursor/projects/c-Projects-Lnwcost/attachments/a0605cca-b4e4-4c22-bd37-4f8577abe1e6/PO691222-01.pdf";

describe("parseProcurementMarkdown", () => {
  it("reads Swift quotation lines and seller metadata", async () => {
    if (!existsSync(qoPath)) return;
    const md = await toMarkdownBytes(readFileSync(qoPath), formatFromPath(qoPath));
    const parsed = parseProcurementMarkdown(md);
    expect(parsed.meta.supplierName).toBe("Swift engineering and service company limited");
    expect(parsed.meta.docNumber).toBe("QO-20261100016");
    expect(parsed.lines.map((line) => line.amount)).toEqual(["4690.00", "6860.00"]);
    expect(parsed.meta.statedTotal).toBe("12358.50");
    expect(parsed.lines[0]?.name).toContain("ESD RUBBER MAT");
    expect(parsed.lines[0]).toMatchObject({
      sku: "P03221",
      unitPrice: "670.00",
      vatRate: "7",
      spec: "ESD RUBBER MAT 900*1300*2mm",
    });
    expect(parsed.meta.sellerTaxId).toBe("0105562098511");
    expect(parsed.meta.sellerAddress).toBe(
      "53 Phathanachonnabot 4\nKlongsongtonnoon Ladkrabang\nBangkok Thailand 10520",
    );
    expect(parsed.meta.dueDate).toBe("2026-12-05");
    expect(parsed.payments.map((payment) => payment.accountNumber)).toEqual(["430-0-38270-8", "220-8-61525-7"]);
    if (/ติดต่อกลับ|ตอบกลับ/i.test(md)) {
      expect(parsed.meta.salesperson).toBe("กัญทิมา");
    }
  });

  it("maps ติดต่อกลับ contact line into salesperson", () => {
    const md = [
      "**Seller : Swift engineering and service company limited**",
      "ติดต่อกลับ กัญทิมา 0990649152",
      "0989953993",
      "|1|P03221|MAT|1|ชิ้น|670|670|",
    ].join("\n");
    expect(parseProcurementMarkdown(md).meta.salesperson).toBe("กัญทิมา");
  });

  it("reads Thai pipe rows from engineering quote", async () => {
    if (!existsSync(qtPath)) return;
    const md = await toMarkdownBytes(readFileSync(qtPath), formatFromPath(qtPath));
    const parsed = parseProcurementMarkdown(md);
    expect(parsed.meta.supplierName).toContain("สหรุ่งเรือง");
    expect(parsed.meta.docNumber).toBe("QT2026110059");
    expect(parsed.meta.statedTotal).toBe("9630.00");
    expect(parsed.lines).toHaveLength(5);
    expect(parsed.lines[0]).toMatchObject({ name: expect.stringMatching(/Shaft/i), quantity: "2", amount: "2600.00", unitPrice: "1300.00" });
    expect(parsed.lines[0]?.spec).toMatch(/SS400/i);
    expect(parsed.meta.sellerTaxId).toBe("0243556001142");
    expect(parsed.meta.sellerBranch).toBe("สำนักงานใหญ่");
    expect(parsed.meta.sellerBranchCode).toBe("00000");
    expect(parsed.meta.validityText).toBe("7 วัน");
    expect(parsed.lines.map((line) => line.amount)).toEqual(["2600.00", "2300.00", "1900.00", "1300.00", "900.00"]);
  });

  it("splits a comparison PDF that stacks one quotation per company", () => {
    const md = [
      "### บริษัท สยาม พรีซิชั่น จำกัด",
      "# ใบเสนอราคา",
      "เลขที่: SPM-QUO-2026-0891",
      "|1|SKU-A|เครื่องกัด|1|เครื่อง|4,200,000.00|4,200,000.00|",
      "จำนวนเงินรวม 5,317,900.00 สุทธิ",
      "### บริษัท อีสเทิร์น เทค จำกัด",
      "# ใบเสนอราคา",
      "เลขที่: ETA-QT-260412",
      "|1|SKU-B|เครื่องศูนย์|1|เครื่อง|4,450,000.00|4,450,000.00|",
      "จำนวนเงินรวม 5,542,600.00 สุทธิ",
      "### บริษัท คินทาโร่ แมชชีนเนอรี่ จำกัด",
      "# ใบเสนอราคา",
      "เลขที่: KTR-2026-Q114",
      "|1|SKU-C|เครื่อง Milling|1|เครื่อง|3,950,000.00|3,950,000.00|",
      "จำนวนเงินรวม 5,093,200.00 สุทธิ",
    ].join("\n");
    const docs = parseProcurementDocuments(md);
    expect(docs.map((doc) => doc.meta.supplierName)).toEqual([
      "บริษัท สยาม พรีซิชั่น จำกัด",
      "บริษัท อีสเทิร์น เทค จำกัด",
      "บริษัท คินทาโร่ แมชชีนเนอรี่ จำกัด",
    ]);
    expect(docs.map((doc) => doc.meta.docNumber)).toEqual(["SPM-QUO-2026-0891", "ETA-QT-260412", "KTR-2026-Q114"]);
    expect(docs.map((doc) => doc.meta.statedTotal)).toEqual(["5317900.00", "5542600.00", "5093200.00"]);
    expect(docs.map((doc) => doc.lines.map((line) => line.amount))).toEqual([
      ["4200000.00"],
      ["4450000.00"],
      ["3950000.00"],
    ]);
    expect(parseProcurementDocuments("### บริษัท เดี่ยว จำกัด\n|1|ชื่อ|1|ชิ้น|10|").length).toBe(1);
  });

  it("reads Four Engineering PQT glued Thai rows and net total (not CUSTOMER header)", () => {
    const md = [
      "Quotation /ใบเสนอราคา",
      "บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่นส์ จำกัด",
      "CUSTOMER",
      "คุณเอกQuote Number :PQT-260922-01",
      "1งานสํารวจจัดทําแนวและเตรียมพืѸนทีѷ/มัดจําค่าของ1งวด630,000.00630,000.00",
      "2งานจัดส่ง1งวด1,000,000.001,000,000.00",
      "3งานขุดหลุม1งวด1,000,000.001,000,000.00",
      "4งานติดตั้ง1งวด500,841.12500,841.12",
      "Sub Total /รวมเงิน3,130,841.12",
      "Vat 7% /ภาษีมูลค่าเพิ่ม7%219,158.88",
      "Net Total /รวมเงินทั้งสิ้น3,350,000.00",
    ].join("\n");
    const parsed = parseProcurementMarkdown(md);
    expect(parsed.meta.statedTotal).toBe("3350000.00");
    expect(parsed.meta.customerName).toContain("เอก");
    expect(parsed.lines).toHaveLength(4);
    expect(parsed.lines.map((line) => line.amount)).toEqual([
      "630000.00",
      "1000000.00",
      "1000000.00",
      "500841.12",
    ]);
    expect(parsed.lines.some((line) => /CUSTOMER|Quote\s*Number/i.test(line.name))).toBe(false);
    expect(parsed.lines[0]?.name).toContain("พื้นที่");
    expect(parsed.lines[0]?.name).not.toMatch(/[\u0400-\u04FF]/);
  });

  it("splits stacked Thai issued docs and reads customer name on tax invoice layout", () => {
    const md = [
      "บริษัทโฟร์เอ็นจิเนียริ่งโซลูชั่นส์จำกัดใบกำกับภาษี/ใบส่งสินค้า",
      "เลขประจำตัวผู้เสียภาษี0105569018211",
      "เลขประจำตัวผู้เสียภาษี0205569043983เลขที่/ No.IN-202611-04",
      "ชื่อลูกค้า/ Nameบริษัทข้าวหลามไดร์ฟวิ่งเร้นจ์จำกัดกำหนดชำระเงิน/ Due Date26/11/2026",
      "1งานจัดส่งปลอกเสา1500,000.00500,000.00",
      "จำนวนเงินรวมทั้งสิ้นNet Total535,000.00",
      "บริษัทโฟร์เอ็นจิเนียริ่งโซลูชั่นส์จำกัดใบวางบิล/ใบแจ้งหนี้",
      "ชื่อลูกค้า/ Nameบริษัทข้าวหลามไดร์ฟวิ่งเร้นจ์จำกัด",
      "จำนวนเงินรวมทั้งสิ้นNet Total535,000.00",
    ].join("\n");
    const docs = parseProcurementDocuments(md);
    expect(docs.length).toBe(2);
    expect(docs[0]!.meta.customerName).toContain("ข้าวหลาม");
    expect(docs[0]!.lines[0]!.amount).toBe("500000.00");
    expect(docs[0]!.meta.statedTotal).toBe("535000.00");
  });

  it("reads seller fields stacked under labels the way this app prints a PO", () => {
    const md = [
      "บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่นส์ จำกัด",
      "ใบสั่งซื้อ",
      "เลขที่  PO691120-01",
      "ผู้ขาย",
      "หจก. สหรุ่งเรืองวิศวกรรม",
      "ผู้ติดต่อ",
      "คุณไอยารัช",
      "ที่อยู่",
      "23/2 ม.5 ต.บางพระ อ.เมือง จ.ฉะเชิงเทรา 24000",
      "เลขประจำตัวผู้เสียภาษี",
      "0243556001142",
      "โทร",
      "038-086860",
      "|1|Shaft|2|เส้น|1300|2600|",
    ].join("\n");
    const parsed = parseProcurementMarkdown(md);
    expect(parsed.meta.supplierName).toContain("สหรุ่งเรือง");
    expect(parsed.meta.sellerAddress).toContain("24000");
    expect(parsed.meta.sellerTaxId).toBe("0243556001142");
    expect(parsed.meta.sellerPhone).toContain("038");
    expect(parsed.meta.salesperson).toContain("ไอยารัช");
  });

  it("reads vendor name from a purchase order seller label", () => {
    const md = [
      "### บริษัท ซื้อเอง จำกัด",
      "ใบสั่งซื้อ",
      "เลขที่: PO691120-01",
      "ผู้ขาย: หจก. สหรุ่งเรืองวิศวกรรม",
      "ที่อยู่: 88/5 ถนนรังสิต ปทุมธานี 12130",
      "เลขประจำตัวผู้เสียภาษี: 0243556001142",
      "|1|เพลา|2|เส้น|1300|2600|",
    ].join("\n");
    const parsed = parseProcurementMarkdown(md);
    expect(parsed.meta.supplierName).toContain("สหรุ่งเรือง");
    expect(parsed.meta.sellerTaxId).toBe("0243556001142");
    expect(parsed.meta.sellerAddress).toContain("12130");
  });

  it("reads supplier from issued PO party label ซัพพลายเออร์ (stacked and glued pdf text)", () => {
    const stacked = [
      "บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่นส์ จำกัด",
      "ใบสั่งซื้อ",
      "เลขที่ PO691222-01",
      "ซัพพลายเออร์",
      "หจก. สหรุ่งเรืองวิศวกรรม",
      "ผู้ติดต่อ",
      "คุณไอยารัช",
      "|1|Shaft|2|เส้น|1300|2600|",
    ].join("\n");
    expect(parseProcurementMarkdown(stacked).meta.supplierName).toContain("สหรุ่งเรือง");

    const glued =
      "ซัพพลǨยเออร์Swift engineering and serviceผู้ติดต่อกัญทิมา\ncompany limitedโทร098-995-3993\n|1|mat|1|ชิˣน|100|100|";
    const fromGlued = parseProcurementMarkdown(glued);
    expect(fromGlued.meta.supplierName.toLowerCase()).toContain("swift engineering");
  });

  it("prefers ซัพพลายเออร์ over our header on issued PO even when QO appears in doc number", () => {
    const md = [
      "บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่นส์ จำกัด",
      "ใบสั่งซื้อ",
      "เลขที่ QO691222-01",
      "เลขที่ PO691222-01",
      "ซัพพลายเออร์",
      "Swift engineering and service company limited",
    ].join("\n");
    const parsed = parseProcurementMarkdown(md);
    expect(parsed.meta.supplierName.toLowerCase()).toContain("swift");
    expect(parsed.meta.supplierName).not.toMatch(/โฟร์/);
  });

  it("reads supplier from PO691222-01.pdf text layer", async () => {
    if (!existsSync(po691Path)) return;
    const text = await pdfLayoutPlainText(new Uint8Array(readFileSync(po691Path)));
    const parsed = parseProcurementMarkdown(text);
    expect(parsed.meta.supplierName.toLowerCase()).toContain("swift");
    expect(parsed.meta.supplierName).not.toMatch(/ผู้ติดต่อ/);
    expect(parsed.meta.sellerTaxId).toBe("0105562098511");
    expect(parsed.meta.customerTaxId).toBe("0105569018211");
    expect(parsed.meta.statedTotal).toBe("12358.50");
  }, 20000);

  it("keeps commercial fields from the comparison quotation", () => {
    const path = "C:/Users/chach/AppData/Local/Temp/quote-md.txt";
    if (!existsSync(path)) return;
    const docs = parseProcurementDocuments(readFileSync(path, "utf8"));
    expect(docs[0]?.meta).toMatchObject({
      docDate: "2026-03-12",
      sellerTaxId: "0105558012948",
      customerName: "บริษัท แอดวานซ์ อุตสาหกรรม การผลิต จำกัด (มหาชน)",
      validityText: "30 วัน",
      dueDate: "2026-04-11",
    });
    expect(docs[0]?.meta.sellerAddress).toContain("10570");
    expect(docs[0]?.meta.salesperson).toContain("กิตติศักดิ์");
    expect(docs[0]?.lines.map((line) => line.amount)).toEqual(["4200000.00", "380000.00", "150000.00", "240000.00"]);
    expect(docs[0]?.lines[3]?.unit).toBe("สัญญา");
    expect(docs[2]?.meta.customerName).toContain("แอดวานซ์");
    expect(docs[0]?.meta.termsNote).toContain("เครดิต 60 วัน");
  });

  const coverPaths = [
    "c:/Users/chach/.cursor/projects/c-Projects-Lnwcost/attachments/bbb99b33-2a09-4fc2-a14d-a4af674a7a45/691130-021_1.pdf",
    "c:/Users/chach/.cursor/projects/c-Projects-Lnwcost/attachments/bbb99b33-2a09-4fc2-a14d-a4af674a7a45/691130-021.pdf",
  ];

  it("reads English quotation from pdfjs text layer with glued unit-price columns", () => {
    const md = readFileSync(join(import.meta.dirname, "fixtures/oriental-motor-pdf-layer.txt"), "utf8");
    const parsed = parseProcurementMarkdown(md);
    expect(parsed.meta.docNumber).toBe("OMT-065674");
    expect(parsed.meta.statedTotal).toBe("9724.16");
    expect(parsed.lines).toHaveLength(2);
    expect(parsed.lines[0]).toMatchObject({
      sku: "5IK90GE-SW2T",
      name: "MOTOR AC 3 PHASE OUTPUT 90W",
      amount: "5609.00",
      quantity: "1",
    });
    expect(parsed.lines[1]).toMatchObject({ sku: "5GE5S", name: "GEARBOX FOR ELECTRIC MOTOR", amount: "3479.00" });
  });

  it("reads English Vision quotation with vendor header and stacked line rows", () => {
    const md = readFileSync(join(import.meta.dirname, "fixtures/oriental-motor-vision.txt"), "utf8");
    const parsed = parseProcurementMarkdown(md);
    expect(parsed.meta.supplierName).toBe("ORIENTAL MOTOR (THAILAND) CO., LTD");
    expect(parsed.meta.docNumber).toBe("OMT-065674");
    expect(parsed.meta.statedTotal).toBe("9724.16");
    expect(parsed.meta.vatMode).toBe("exclusive");
    expect(parsed.meta.sellerPhone).toBe("02-251-1871");
    expect(parsed.meta.sellerEmail).toBe("kittiyout.a@orientalmotor.co.th");
    expect(parsed.meta.customerPhone).toMatch(/0616495551/);
    expect(parsed.meta.salesperson).toBe("Kittiyout Amonrathat");
    expect(parsed.lines).toHaveLength(2);
    expect(parsed.lines[0]).toMatchObject({ sku: "5IK90GE-SW2T", amount: "5609.00", quantity: "1" });
    expect(parsed.lines[1]).toMatchObject({ sku: "5GE5S", amount: "3479.00", quantity: "1" });
    expect(parsed.payments[0]).toMatchObject({
      bankName: "SCB",
      accountNumber: "059-2-70424-1",
      accountType: "ออมทรัพย์",
    });
  });

  it("reads Cover Science quotation with inclusive VAT and clean item text", async () => {
    const coverPath = coverPaths.find((path) => existsSync(path));
    if (!coverPath) return;
    const md = await toMarkdownBytes(readFileSync(coverPath), formatFromPath(coverPath));
    const parsed = parseProcurementMarkdown(md);
    expect(parsed.meta.supplierName).toBe("บริษัท คัฟเวอร์ซายน์ จำกัด");
    expect(parsed.meta.sellerAddress).toContain("ถนนพระราม4");
    expect(parsed.meta.sellerPhone).toMatch(/2350-2563/);
    expect(parsed.meta.sellerMobile).toMatch(/2249-5612/);
    expect(parsed.meta.sellerEmail).toContain("coverscience");
    expect(parsed.meta.salesperson).toBe("เกียรติศักดิ์ กฤตยานำสิน");
    expect(parsed.meta.vatMode).toBe("inclusive");
    expect(parsed.meta.statedTotal).toBe("38520.00");
    expect(parsed.lines[0]?.amount).toBe("38520.00");
    expect(parsed.lines[0]?.name).toMatch(/Pump Head/i);
    expect(parsed.lines[0]?.name).not.toMatch(/หมายเหตุ/);
  });
});