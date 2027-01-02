# OCR และการดึงข้อมูลจากเอกสารจับ

เอกสารอ้างอิงโดเมน: [`CONTEXT.md`](../CONTEXT.md) (captured quote / bill, VAT mode, ซัพพลายเออร์ vs บริษัทผู้ใช้)

เป้าหมาย: อ่าน **ใบเสนอราคา / บิลที่จับจากซัพพลายเออร์** ให้ได้ `DraftDocument` ที่ครบพอสำหรับเทียบราคา สั่งซื้อ และบันทึกชีต — ไม่สับสนกับเอกสารที่ออกเอง (PQT / PO)

---

## ภาพรวมเส้นทาง

```mermaid
flowchart TD
  subgraph upload [อัปโหลด]
    IMG[รูป / กล้อง]
    PDF[PDF / Office]
  end

  IMG --> PADDLE["/api/ocr/paddle"]
  PADDLE -->|ล้มเหลว| VISION_IMG["/api/ocr/vision"]
  VISION_IMG -->|ล้มเหลว| EXTRACT["/api/extract + layout"]
  PADDLE --> PARSE["parseProcurementMarkdown"]
  VISION_IMG --> CHOOSE["chooseProcurementParse"]
  EXTRACT --> CHOOSE
  IMG -->|ออฟไลน์| TESS["browser Tesseract"]
  TESS --> PARSE

  PDF --> ANYDOC["Anydoc → markdown"]
  ANYDOC --> PARSE
  ANYDOC -->|needsOcr หรือคะแนนต่ำ| VISION_PDF["Vision: รูปหน้า 1 + layout ตาราง"]
  VISION_PDF -->|เรนเดอร์หน้าไม่ได้| BROWSER["เบราว์เซอร์เรนเดอร์หน้า 1 → /api/ocr/vision"]
  BROWSER --> CHOOSE

  PARSE --> DRAFT[DraftDocument]
  CHOOSE --> DRAFT
  DRAFT --> SHEET["buildSyncRecords → ชีต"]
```

| ชนิดไฟล์ | ลำดับการอ่าน | โค้ดหลัก |
|----------|----------------|----------|
| รูป / กล้อง (ออนไลน์) | PaddleOCR → Vision (ถ้า `imageCaptureReadTrusted` เป็นเท็จ) พร้อม `chooseProcurementParse` + layout จากคำ → Tesseract ในเครื่อง | `capture-ingest.ts`, `extraction-quality.ts` (`imageCaptureReadTrusted`), `scanned-pdf-client.ts` (`applyVisionResponseToDraft`), `src/app/api/ocr/*` |
| รูป (ออฟไลน์) | Tesseract (`tha`) ในเบราว์เซอร์ | `browser-ocr.ts` → `applyOcrText` |
| PDF / Office | Anydoc → markdown → parser; Anydoc `needsOcr` แต่มีเลเยอร์ข้อความ → pdfjs layout โดยไม่ต้องเปิด consent OCR; PDF สแกนจริง → Vision เมื่อ consent เปิด | `anydoc/convert.ts`, `/api/convert/document`, `vision-document.ts`, `scanned-pdf-client.ts` |
| ใบเสร็จย่อ | `receipt-text.ts` แข่งกับ procurement parser ใน `applyOcrText` | `browser-ocr.ts` |

ทุกเส้นทางที่ได้ข้อความ/ตาราง **จบที่ parser เดียว**: `parseProcurementMarkdown` (`procurement-markdown.ts`) หรือ `chooseProcurementParse` เมื่อ Vision ส่งทั้ง **plain text** และ **layout markdown** (`vision-layout.ts`)

**เซสชัน:** `/api/ocr/vision`, `/api/extract` และ PDF สแกนในเบราว์เซอร์ ต้อง `requireSession` เมื่อมี `GOOGLE_VISION_API_KEY` — ผู้ใช้ที่ยังไม่ล็อกอินจะได้ `draft.note` จาก `VISION_LOGIN_NOTE` ใน `vision-login-copy.ts` (`capture-ingest.ts`, `scanned-pdf-client.ts`); Tesseract ในเครื่องยังลองได้

---

## การแปลง PDF / Office (`convertDocumentBytes`)

1. `toMarkdownBytes` (Firecrawl Anydoc)
2. `parseProcurementDocuments` — แยกหลายใบในไฟล์เดียว (`splitQuotationMarkdown`: หัว `### บริษัท …`)
3. PDF เท่านั้น: อ่านเลเยอร์ข้อความด้วย `pdfjs` เรียงพิกัด (`pdfLayoutPlainText`) แล้ว `preferProcurementParse` รวมกับผล Anydoc — รายการ/หัวใบจากชุดที่คะแนนดีกว่า (`src/lib/pdf/layout-text.ts`, `choose-parse.ts`)
4. ถ้า PDF **ไม่มีรายการ** หรือ `needsVisionRead` (ยอดไม่สอดคล้องรายการ) → `convertWithGoogleVision`
5. ถ้า Anydoc โยน `needsOcr` → ลอง `pdfLayoutPlainText` + parser ก่อน (ไม่ใช้ Vision); ถ้ายังว่างหรือยอดไม่น่าเชื่อถือและ `consent.ocr` เปิด → Vision (ต้องมี `GOOGLE_VISION_API_KEY`)
6. ถ้าเซิร์ฟเวอร์เรนเดอร์หน้าไม่ได้ หรือได้ใบว่าง (canvas ของ `pdf-to-img` ไม่ขึ้นบน Vercel) → เบราว์เซอร์เรนเดอร์หน้า 1 แล้วส่ง JPG ไป `/api/ocr/vision` (`scanned-pdf-client.ts`) ทั้งตอนอัปโหลดและตอนเปิดกลุ่มที่ใบยังว่าง พร้อมพิกัดคำ
7. ผลลัพธ์รวม `lines`, `meta`, `payments` ผ่าน `presentDocumentFields` → `fillDraftFromAnydoc`

---

## ลำดับดึงรายการใน `parseProcurementMarkdown`

Parser ลองทีละกลยุทธ์ **จนได้รายการราคา** แล้วเรียก `finishParse` (facts + VAT + ทำความสะอาดชื่อ):

| ลำดับ | ฟังก์ชัน | เมื่อใช้ |
|-------|----------|---------|
| 1 | `parseVisionBlockQuotation` | บล็อกข้อความแบบ Vision ไทย (เลขแถว + จำนวน + เงินเรียงลงมา) |
| 2 | `parseEnglishInlinePdfQuoteRows` | ใบ `QUOTATION` อังกฤษจากเลเยอร์ PDF: ชื่อ+ราคาต่อหน่วย+จำนวนเงินติดบรรทัดเดียว (TCPDF / Oriental Motor) |
| 3 | `parseEnglishStackedQuoteLines` | ใบ `QUOTATION` อังกฤษ: รหัสสินค้า / คำอธิบาย / THB คนละบรรทัด (เช่น Oriental Motor จาก Vision) |
| 4 | `parseLooseNumberedRows` | แถว `1. **ชื่อ** qty … amount` |
| 5 | `parseThaiInlineQuoteRows` | ใบไทยบรรทัดเดียวหลัง pdfjs layout (`1ชื่อ…2แผ่นราคา…`) |
| 6 | `parseThaiStackedQuoteRows` | ใบไทยจากรูป/PaddleOCR ที่คอลัมน์ละบรรทัด (เลขแถว ชื่อ จำนวน หน่วย ราคา จำนวนเงิน) |
| 7 | `parseIndexedPipeRows` | ตาราง pipe ไทย (`|1|รหัส|…|`) |
| 8 | `parseMarkdownTables` → `parseTabular` | ตาราง markdown มาตรฐาน (หัวคอลัมน์ไทย/อังกฤษ) |
| 9 | แถวดิบ → `parseTabular` | fallback |

`finishParse` ทำ: `stripProductLineNoise`, `splitProductSpec`, `peelSku`, `readDocumentFacts`, `inferVatModeFromMarkdown`

---

## หัวเอกสาร (`extractProcurementMeta`)

| ฟิลด์ | แหล่งหลัก |
|-------|-----------|
| ซัพพลายเออร์ | หัว `บริษัท…` / **`extractQuoteHeaderSeller`** (ชื่อก่อนป้าย `ชื่อลูกค้า`) / **`extractInterleavedSellerName`** (`**Seller : …**` + `**company limited**` บนบรรทัดเดียวจาก Anydoc) / **`extractLabeledVendorName`** — ป้าย **`ผู้ขาย`** หรือ **`ซัพพลายเออร์`** (ใบสั่งซื้อที่ออกเอง ตรง PDF) แบบคนละบรรทัดหรือติดชื่อบนบรรทัดเดียวจาก pdfjs; ตัดชื่อที่ป้าย `ผู้ติดต่อ` ติดมา; **`repairThaiQuoteOcr`** (`repairIssuedDocPdfGlyphs`) แก้ฟอนต์เพี้ยนในเลเยอร์ข้อความ PDF เอกสารออก / **`extractEnglishSupplierName`** (บรรทัด `… CO., LTD` สะอาด ก่อนป้าย `Company` — ข้ามบรรทัดที่ปน `**Doc.` โทร อีเมล) |
| เลขภาษีซัพพลายเออร์ | รับทั้ง 13 หลักและแบบมีขีด `0-0000-00000-00-0`; บนใบสั่งซื้อที่ออกเอง เลขในหัวใบเป็นของผู้ซื้อ (`customerTaxId`) เลขใต้ป้ายซัพพลายเออร์เป็นของผู้ขาย — ห้ามใช้เลขบริษัทเราเป็น `sellerTaxId` |
| เลขที่ | `เลขที่`, `Doc No`, **`Ref No`**, `QO-…`, `OMT-…` |
| วันที่ | `Issue Date`, `dd/mm/yyyy`, **`dd-Month-yyyy`**, วันที่ไทยยาว, `วันที่ 22 ธันวาคม 2569` |
| ยอดรวม | `จำนวนเงินรวม`, ยอด **`THB` ตัวสุดท้าย** หลัง `Sub Total`/`Total` (ใบอังกฤษ), `Total Amount` |
| ชนิด | `quote` ถ้ามี `quotation` / ใบเสนอราคา |

**ตัดบล็อกผู้ซื้อออกจากหัวผู้ขาย**

- `vendorMarkdownSlice` — ก่อน `ถึง` / `TO` / `Customer:` / `ชื่อลูกค้า`
- `englishVendorSlice` — ก่อน `Company` (ฝั่งลูกค้าบนใบอังกฤษ)

---

## ชื่อและข้อความไทย (`document-facts.ts`)

| กฎ | ฟังก์ชัน |
|----|----------|
| เลเยอร์ PDF: `ํา`→`ำ`, `ำา`→`ำ`, `ํ`+วรรณยุกต์+`า`→วรรณยุกต์+`ำ`, สลับวรรณยุกต์หลังสระ/` )`, `É`/`Ê`/`Í` → วรรณยุกต์ไทย | `normalizePdfThaiText` |
| คำเพี้ยนซ้ำจาก PaddleOCR บนใบไทย (ถนน/จังหวัด/ชื่อที่อยู่) | `repairThaiQuoteOcr` |
| คำ **`จำกัด`** มีช่องว่างหน้าเสมอ ไม่ติดคำก่อนหน้า (มาตรฐาน DBD) | `normalizeThaiCompanySuffix` |
| แก้ OCR ชื่อนิติบุคคล (บริษัท / โซลูชั่นส์ / คัฟเวอร์ซายน์ ฯลฯ) | `normalizeThaiPartyOcr` |
| ชื่อบุคคล แยกจาก suffix บริษัท | `normalizeThaiPersonOcr` |
| **`ฝ่ายขาย`** เป็นแผนก ไม่ใช่ชื่อผู้ติดต่อ | `stripSalesDepartmentLabel` |
| ลายเซ็น `Kiatisak (ชื่อไทย)` และชื่อ `นางสาว…` ก่อน `โทร.` ท้ายใบ | `extractSalespersonFromMarkdown` |
| เว็บไซต์ `www.…` เมื่อไม่มี `https://` | `readDocumentFacts` |
| ตัด `หมายเหตุ` / จำนวนเงินเป็นตัวอักษรออกจากชื่อสินค้า | `stripProductLineNoise` |
| ป้าย `ชื่อโปรเจกต์:` และป้ายเก่า `ชื่อโครงการ:` ใส่ `referenceNo` ถ้าว่าง | `readDocumentFacts` |

---

## ที่อยู่ โทรศัพท์ อีเมล ผู้ติดต่อ

`readDocumentFacts` ใน `src/lib/parse/document-facts.ts` แยกส่วนผู้ซื้อจากป้าย เช่น ลูกค้า, ผู้ซื้อ, Customer, Buyer, Bill To ก่อนอ่านที่อยู่จาก PDF หรือข้อความ OCR รูปภาพ `labeledAddress` เก็บข้อความหลายบรรทัดตามภาษาต้นฉบับ ไม่เติมรหัสไปรษณีย์หรือแปลชื่อพื้นที่ หากไม่พบส่วนผู้ซื้อจะไม่คัดลอกถนนของผู้ขายไปให้ผู้ซื้อ ทดสอบใน `document-facts.test.ts`

`browser-ocr.ts` ไม่ใช้ที่อยู่จากตัวอ่านใบเสร็จเป็นที่อยู่ผู้ขายเมื่อพบชื่อหรือที่อยู่ผู้ซื้อ ส่วน `ai/provider.ts` กำชับให้เว้นว่างเมื่อไม่ทราบว่าเป็นที่อยู่ฝ่ายใด `QuickReviewPanel` ให้แก้ `sellerAddress` และ `customerAddress` แยกกันใน “ที่อยู่และผู้ติดต่อ” หาก `addressColumns` คืน `{}` สำหรับข้อความที่ไม่ว่าง จะแจ้งให้ตรวจต้นฉบับโดยไม่เปลี่ยนข้อความในฉบับร่างหรือห้ามบันทึก

| ฟิลด์ | กฎ |
|-------|-----|
| ที่อยู่ผู้ขาย | `thaiStreetAddress`, `englishAddressBlock`, **`extractEnglishSellerAddress`**, `cleanPartyAddress` — ไม่ดึงที่อยู่ลูกค้ามาใส่ผู้ขาย |
| โทรซัพพลายเออร์ | **`englishVendorSlice` + ป้าย `Tel:`** เท่านั้น (รองรับ `+66-(0)2-…` → `02-251-1871`); ป้ายซ้อน `โทร` ห้ามจับ `โทรศัพท์` ของลูกค้า |
| โทรลูกค้า | ใต้บล็อก `Company` → `customerPhone` (ไม่ใส่ `sellerPhone`) |
| โทรสำรอง | `sellerMobile` (เบอร์ที่สองในหัวผู้ขาย หรือป้าย `เบอร์มือถือ`) |
| อีเมลผู้ขาย | ใน vendor slice ก่อน หรืออีเมลที่ไม่ใช่เมลลูกค้า (`support.ab9@…` = ลูกค้า) |
| ผู้ติดต่อไทย (ติดต่อกลับ) | ป้าย **`ติดต่อกลับ` / `ผู้ติดต่อกลับ` / `ตอบกลับ`** แล้วชื่อคน (ตัดเบอร์หลังชื่อ) — `extractSalespersonFromMarkdown` |
| **`ฝ่ายบริการลูกค้า`** | แผนก → `preparedBy` ไม่ใช่ผู้ติดต่อ — `stripSalesDepartmentLabel` |
| ผู้ติดต่ออังกฤษ | บรรทัดหลัง **`From`** (ไม่ดึงคำ `E-Mail` มาต่อท้ายชื่อ) |
| ยอดเงินเป็นคำไทย (`…บาทถ้วน` / `…สตางค์`) | ไม่ใช่ผู้ติดต่อ — `isThaiBahtAmountWords` + `contactPersonOnly` (ท้าย PDF / OCR สลับบรรทัด) |

---

## รายการสินค้าใน UI

ข้อมูลดิบเก็บ **`name`**, **`sku`**, **`spec`** แยกใน `DraftLine`

การแสดงผล: **`src/lib/line-item-display.ts`**

- ใบอังกฤษที่รหัสกับคำอธิบายแยกบรรทัด → **รหัสบรรทัดแรก ชื่อบรรทัดถัดไป** (ตรงลำดับในไฟล์)
- Anydoc ใส่ชื่อซ้ำท้ายแถว (Swift) → เก็บ `spec` = บรรทัดล่าง; `line-item-display` แสดง `name (sku)` แล้ว `spec` สองบรรทัดตามใบ
- ใบไทยทั่วไป → ชื่อก่อน รหัส/สเปกบรรทัดถัดไป
- ใช้ในตารางใบเสนอราคาที่จับ (`home-import-quote-lines.tsx` ผ่าน `LineItemDetail`) และตอนเติมบรรทัดใน `PoForm` (`lineItemDisplayFromParts`)
- `purchaseLineDescription` รวมชื่อ+รหัสเป็นสตริงเดียวสำหรับส่งออก/เทส ไม่ใช่ป้ายบนจอ

---

## VAT (`vat-mode.ts`)

`inferVatModeFromMarkdown` เลือก `inclusive` | `exclusive` | `none` โดยเทียบ:

- ผลรวมรายการ กับ `statedTotal` (รวมส่วนลดท้ายบิลแล้วบวก 7% ถ้ายอดสุทธิตรง)
- ข้อความในเอกสาร (รวม VAT แล้ว / บวก 7% ฯลฯ) — ใช้เมื่อตัวเลขยังไม่ชี้ชัด

ใบที่โชว์ยอดก่อนภาษี + ภาษีมูลค่าเพิ่ม + รวมทั้งสิ้น เป็น `exclusive` แม้มีประโยค «ราคารวมภาษี…แล้ว»

ตัวอย่างที่ยืนยันแล้ว: Cover Science รวม VAT แล้ว (`inclusive`); Oriental Motor แยก Sub Total + VAT (`exclusive`)

---

## บัญชีธนาคาร → ชีต

`readDocumentFacts` สร้าง `payments[]`:

- บรรทัด `Bank Details: … Saving Account # 059-2-70424-1`
- รูปแบบ `Saving …`, `เลขที่บัญชี`, `Account No`
- แมปชื่อเต็ม → รหัสย่อ (`Siam Commercial` → `SCB`, กสิกร → `KBANK`, …)

ลงชีต: `buildSyncRecords` → แท็บ **`bank_accounts`** (`rows.ts`: `bank_name`, `account_number`, `account_type`, `account_name`)

เทสต์: `rows.oriental-bank.test.ts`, Swift ใน `procurement-markdown.test.ts` (บัญชีหลายเลข)

---

## คุณภาพและ Vision ซ้ำ

| โมดูล | หน้าที่ |
|-------|--------|
| `extraction-quality.ts` | `needsVisionRead` — ไม่มีรายการ / ยอดรายการไม่ตรงยอดพิมพ์; `readScore` เปรียบ Anydoc vs Vision |
| `choose-parse.ts` | เลือก plain vs layout ตาราง; merge meta จากอีกฝั่ง; **ไม่ยึด layout ที่ amount ไม่ใช่ตัวเลข**; ยอดรวมให้ตรงผลรวมรายการเมื่อเป็นไปได้ |
| `markdownTableFromWords` | สร้างตาราง pipe จากพิกัดคำของ Vision (ใช้เมื่อ plain parse ได้ meta แต่ตารางพัง) |

---

## จาก draft ถึง UI / ชีต

1. `fillDraftFromAnydoc` / `applyOcrText` / `capture-ingest` — ใส่ lines + facts + `payments` + `vatMode` ผ่าน `presentDocumentFields` รวม `sellerBranch` / `customerBranch`
2. `resolveSellerParty` (`seller-from-draft.ts`) — ที่อยู่ / โทร 2 ช่อง / ผู้ติดต่อ → `QuoteView` / `PoLaunch`
   สาขาผู้ขายอ่านจาก `parseBranchFromText` (`party-branch.ts`) เป็นสำนักงานใหญ่หรือสาขาที่ตามด้วยเลข คำว่า สำนักงาน อย่างเดียวไม่ถือเป็นสำนักงานใหญ่ ใบในคิวที่ยังไม่มีสาขาจะอ่านไฟล์ซ้ำตอนเปิดสร้างเอกสาร (`refillMissingVendor`) หัวผู้ขายที่มีหลายบรรทัด `สำนักงาน…` + ที่อยู่ (`parseListedVendorOffices`) เก็บใน draft เป็น `sellerListedOffices` (`draftSchema` ต้องคงฟิลด์นี้ตอนซิงก์) และซิงก์ลงแท็บ `suppliers` หลายแถว (สาขาที่ไม่ใช่ใหญ่ใช้ป้าย `สาขา…` แทนคำว่าสำนักงาน) — quote ยังผูก `supplier_id` สาขาหลักของใบ ใบที่บันทึกซ้ำแล้วยังเติมแถวสาขาในแคตตาล็อกได้
3. `joinPartyPhones` — รวมโทรใน PDF/ชีตเมื่อต้องช่องเดียว
4. บันทึกชีต — `buildSyncRecords` (quotes, lines, suppliers, **payments**, history)

---

## เทสต์อ้างอิง (รันก่อน merge ที่แตะ parser)

```powershell
npx vitest run src/lib/parse src/lib/ocr src/lib/line-item-display.test.ts src/lib/sheets/rows.oriental-bank.test.ts
```

| ชุดเทสต์ | ครอบคลุม |
|---------|-----------|
| `procurement-markdown.test.ts` | Swift (อังกฤษ+D/E), สหรุ่ง (pipe ไทย, สาขาสำนักงานใหญ่), หลายใบในไฟล์เดียว, PO label, **`src/lib/parse/fixtures/oriental-motor-vision.txt`**, Cover Science PDF (เมื่อมีไฟล์แนบ) |
| `thai-inline-quote.test.ts` | ใบศุฐิศาจากเลเยอร์ PDF (`fixtures/suthisa-grey-pvc-layer.txt`) — หลายสาขา, แถวบรรทัดเดียว, ส่วนลด |
| `thai-stacked-quote.test.ts` | ใบศุฐิศาจากรูป PaddleOCR (`fixtures/suthisa-grey-pvc-paddle.txt` และ `suthisa-grey-pvc-paddle-live.txt`) — คอลัมน์ละบรรทัด, หัว `ลำคับ`, หน่วยหลุดระหว่างแถว |
| `document-facts.test.ts` | ที่อยู่, suffix จำกัด, ชื่อบุคคล, ฝ่ายขาย, `normalizePdfThaiText`, `presentDocumentFields` คงสาขา |
| `vat-mode.test.ts` | logic VAT |
| `choose-parse.test.ts` | merge plain + layout |
| `extraction-quality.test.ts` | เกณฑ์ Vision |
| `line-item-display.test.ts` | ลำดับบรรทัดรหัส/ชื่อ |
| `rows.oriental-bank.test.ts` | บัญชีธนาคาร → แถวชีต |

**Fixture ใน repo (ไม่ต้องแนบ PDF ใน CI):**

- `src/lib/parse/fixtures/oriental-motor-vision.txt` — ข้อความ Vision ใบ Oriental Motor (อังกฤษ, 2 รายการ, SCB)
- `src/lib/parse/fixtures/oriental-motor-pdf-layer.txt` — เลเยอร์ข้อความ pdfjs ใบ Oriental Motor (คอลัมน์ติดบรรทัดเดียว)
- `src/lib/parse/fixtures/suthisa-grey-pvc-layer.txt` — เลเยอร์ข้อความ PDF ใบศุฐิศา (หลายสำนักงาน, รายการบรรทัดเดียว)
- `src/lib/parse/fixtures/suthisa-grey-pvc-paddle.txt` — ข้อความ PaddleOCR จากรูปใบศุฐิศาใบเดียวกัน (คอลัมน์ละบรรทัด)
- `src/lib/parse/fixtures/suthisa-grey-pvc-paddle-live.txt` — Paddle จากไฟล์อัปโหลดจริง (`ลำคับ`, หน่วยแถว 2 อยู่ก่อนเลขแถว)

**Fixture แบบ optional (มีไฟล์ในเครื่องถึงรัน):**

- `691130-021.pdf` / `691130-021_1.pdf` — Cover Science (ไทย, inclusive VAT, โทร 2 เบอร์, เกียรติศักดิ์ กฤตยานำสิน)
- PDF ใน `attachments/…/QO-20261100016_…`, `QT2026110059…` — Swift / สหรุ่ง

---

## เมื่อเพิ่มรูปแบบใบใหม่

1. ได้ markdown หรือข้อความ Vision จากไฟล์จริง (หรือบันทึกเป็น `.txt` ใน `fixtures/`)
2. เพิ่มเทสต์ assertion ใน `src/lib/parse/` (หรือ `sheets/` ถ้าเกี่ยวกับบัญชี)
3. แก้ parser **ที่ชั้นที่เหมาะสม** (อย่า duplicate logic ระหว่าง Vision block กับ English stack ถ้ารวมได้)
4. **อัปเดตไฟล์นี้** ใน diff เดียวกัน (บังคับ: `.cursor/rules/ocr-pipeline.mdc`)

---

## ตัวแปรและ consent

- `GOOGLE_VISION_API_KEY` — PDF สแกน / `needsOcr`
- Firecrawl Anydoc — PDF ที่อ่าน text layer ได้
- Consent OCR ในการตั้งค่า — เส้นทางรูปที่เรียก Paddle / Vision / extract และ PDF สแกนที่ส่งไป Vision; ถ้าปิดสวิตช์จะไม่อ่านด้วยบริการเหล่านี้

---

## ดัชนีไฟล์สำคัญ

| ไฟล์ | บทบาท |
|------|--------|
| `src/lib/capture-ingest.ts` | อัปโหลดภาพ / ไฟล์, AbortSignal, คิว |
| `src/lib/anydoc/convert.ts` | Anydoc + gate Vision |
| `src/lib/ocr/vision-document.ts` | Vision หน้า PDF บนเซิร์ฟเวอร์ |
| `src/lib/ocr/scanned-pdf-client.ts` | PDF สแกนที่เซิร์ฟเวอร์อ่านไม่ได้ — เรนเดอร์ในเบราว์เซอร์แล้ว Vision |
| `src/lib/ocr/vision-layout.ts` | ตารางจากพิกัดคำ |
| `src/lib/ocr/choose-parse.ts` | รวม plain + layout |
| `src/lib/parse/procurement-markdown.ts` | meta + ลำดับดึงรายการ |
| `src/lib/parse/document-facts.ts` | facts + payments + โทร/ที่อยู่ |
| `src/lib/parse/thai-inline-quote.ts` | แถวใบไทยแบบบรรทัดเดียวหลังเรียงพิกัด pdfjs |
| `src/lib/parse/thai-stacked-quote.ts` | แถวใบไทยจาก OCR รูปที่แยกคอลัมน์คนละบรรทัด |
| `src/lib/pdf/layout-text.ts` | อ่านเลเยอร์ PDF บนเซิร์ฟเวอร์แบบเรียงตำแหน่ง |
| `src/lib/parse/english-quote-stack.ts` | รายการอังกฤษแบบบรรทัดละค่า |
| `src/lib/parse/vat-mode.ts` | VAT mode |
| `src/lib/line-item-display.ts` | การแสดงรหัส/ชื่อสองบรรทัด |
| `src/lib/sheets/rows.ts` | แปลง draft → แถวชีต (ซิงก์จับผ่าน `POST /api/sheets/sync` → `google.ts`) |
| `src/lib/issued-doc/index.ts` | ไม่ใช่ท่อ OCR — เอกสารออกบนชีต (`docs/ARCHITECTURE.md` § Google Sheets modules) |