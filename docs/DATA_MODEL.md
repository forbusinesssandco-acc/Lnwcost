# Data model (ชีต + client)

อ้างอิงคำศัพท์: [`CONTEXT.md`](../CONTEXT.md). แผนที่ API และ state: [`ARCHITECTURE.md`](ARCHITECTURE.md).

## ชั้นความจริง (authority)

| ชั้น | ที่อยู่ | เก็บอะไร | หมายเหตุ |
|------|---------|----------|----------|
| **Google Sheet** | สเปรดชีตที่ผู้ใช้เชื่อม | เอกสารจับ, บรรทัด, suppliers, history, เอกสารออก, purchases, companies | source of truth สำหรับข้อมูลจัดซื้อ. ดาวน์โหลด `.xlsx` (`GET /api/sheets/export-xlsx`) เป็นสำเนา |
| **IndexedDB** | `src/lib/offline/db.ts` (`lnwcost` v5) | สโตร์ `queue`, `sheet_trash`; สโตร์ `companies`, `issued_pos`, `issued_quotes`, `issued_format_previews` รุ่นเก่ายังคงอยู่แต่ไม่อ่านเพื่อไม่ให้ข้อมูลข้ามบัญชี และถูกล้างเมื่อผู้ใช้ออกจากระบบตามพฤติกรรมเดิม | `accountId` มีใน `queue` และ `sheet_trash` |
| **IndexedDB ต่อบัญชี** | `src/lib/companies/account-db.ts` (`lnwcost-companies:<Google sub>`) | `companies`, `issued_pos`, `issued_quotes`, `issued_format_previews` | บัญชีใหม่เริ่มว่าง; ดึงบริษัทของตัวเองจากชีตที่เชื่อม ไม่มีการย้ายแถวเก่าที่ระบุเจ้าของไม่ได้โดยอัตโนมัติ |
| **IndexedDB** | `src/lib/po/device-save-folder.ts` (`lnwcost-device-save`) | handle โฟลเดอร์บันทึกเอกสารออกลงเครื่อง | คนละฐานกับคิวซิงก์ |
| **sessionStorage** | `lnwcost:home-import-queue` | กลุ่ม import บนหน้าหลัก | ไม่ใช่คิวซิงก์เต็มรูป |
| **localStorage** | `lnwcost:sheets:${accountId}`, `lnwcost:consent:${accountId}`, คีย์ `lnwcost:*` อื่น | รายชื่อชีตที่ลิงก์, consent AI, แคชตัวอย่างรูปแบบ, โฟลเดอร์เอกสารออก, ร่างค่าใช้จ่ายโปรเจกต์ | รายการเต็มใน `docs/PRIVACY_INVENTORY.md` § เบราว์เซอร์ |
| **Postgres (optional)** | `DATABASE_URL` → `src/lib/db/` | `users` (ชีตเริ่มต้น, ข้อกำหนด, ban), `activity`, `sheet_trash` (สแนปช็อตแถวที่ยกเลิก 30 วัน), `rate_limits` (โควตา OCR ต่อบัญชี) | ไม่ใช่สมุดบัญชีที่สอง: แถวที่ยังใช้งานอยู่อยู่บนชีตเท่านั้น. ไม่มี URL แล้วโควตาต่อบัญชีไม่ทำงาน |

## แท็บระบบในชีต (`REQUIRED_TABS`)

ชีตใหม่มีหัวคอลัมน์ภาษาอังกฤษแบบ snake_case แถวเดียว ไม่มีแถวคำอธิบายไทย ลำดับคอลัมน์ตาม `REQUIRED_TABS` ใน `src/constants/sheets.ts` (เอกสาร → คู่ค้า/ที่อยู่แยกส่วน → ยอดเงิน → เมตาดาตา) self-heal เติมหัวที่ขาด แล้วเรียงคอลัมน์ระบบกลับตามสคีมา โดยคงคอลัมน์ที่ผู้ใช้เพิ่มเองไว้ท้ายแถว อ่านและเขียนตามชื่อหัวคอลัมน์ ไม่ยึดตำแหน่ง
`companies`, `suppliers`, `customers` มีคอลัมน์ `branch` `branch_code` แยกจาก `note` และแท็บ `contacts` เก็บชื่อผู้ติดต่อ คอลัมน์ `*_branch_name` รุ่นเก่าถูกรวมเข้า `branch` แล้วตัดออกตอนเรียงคอลัมน์ เก็บที่อยู่แยกคอลัมน์ `address_line1`, `address_line2`, `address_subdistrict`, `address_district`, `address_province`, `address_postal_code`, `address_country_code` (`TH`) โดยไม่มีคอลัมน์ `address` รวม
ใน `quotes_and_bills` ใช้ `seller_` และ `customer_` หน้าชุดนี้ ส่วนเอกสารออกทั้ง 7 ชนิดใช้ `counterparty_` แขวงตรงกับตำบล เขตตรงกับอำเภอ ถ้าแยกเขตไม่ได้ให้เก็บข้อความเดิมใน `address_line1`

นิยามหัวคอลัมน์: `src/constants/sheets.ts` — แอป **self-heal** แท็บ/หัวคอลัมน์ผ่าน `src/lib/sheets/heal.ts` ให้ตรง `REQUIRED_TABS`.

| แท็บ | คีย์ใน `TAB_NAMES` / ชื่อแท็บ | บทบาท |
|------|-------------------------------|--------|
| `companies` | companies | บริษัทของเรา (ที่อยู่ ธนาคาร/พร้อมเพย์/เงื่อนไข PQT เริ่มต้น กฎเลขที่ — โลโก้·ลายเซ็นยังเฉพาะเครื่อง) |
| `suppliers` | suppliers | ซัพพลายเออร์ / ผู้ขาย |
| `customers` | customers | ลูกค้า (เอกสารออกที่ไม่ใช่ PO: `pqt` `inv` `dn` `ivi` `bn` `rcpt`) |
| `quotes_and_bills` | quotes | หัวเอกสาร**จับ** — `doc_type`: `quote` \| `bill` |
| `line_items` | lines | บรรทัดของเอกสารจับ + ราคาต่อหน่วยที่คำนวณแล้ว |
| `price_history` | history | ประวัติราคาต่อหน่วยต่อ SKU/รายการ (จากท่อซิงก์) — **ไม่ใช่** ข้อมูลที่หน้า `/history` โหลด |
| `bank_accounts` | banks | บัญชีธนาคารจากเอกสารจับ |
| `po_documents` / `po_document_lines` | — | ใบสั่งซื้อที่ออกเอง (`doc_kind: po`) |
| `pqt_documents` / `pqt_document_lines` | — | ใบเสนอราคาที่ออกเอง (`ISSUED_DOC_KIND_LABEL.pqt`) |
| `inv_documents` / `inv_document_lines` | — | ใบกำกับภาษี (มาตรา 86/4) |
| `dn_documents` / `dn_document_lines` | — | ใบส่งสินค้า |
| `ivi_documents` / `ivi_document_lines` | — | ใบแจ้งหนี้ |
| `bn_documents` / `bn_document_lines` | — | ใบวางบิล |
| `rcpt_documents` / `rcpt_document_lines` | — | ใบเสร็จรับเงิน |
| `purchases` / `purchase_lines` | purchases | บันทึกการซื้อผูกเอกสารจับ (ไม่ใช่ PO ที่ออก) |
| `goods_watch` | goodsWatch | หน้า `/work` ติดตามงานจากเอกสารออก เอกสารจับ หรืองานกำหนดเอง แถวเก่ายังใช้ `po_record_id`; คอลัมน์ใหม่ `status_id` `project_title` `doc_kind` `doc_id` `doc_number` `drive_file_id` `doc_missing` `detail` (งานกำหนดเอง) |
| `work_checklist` | workChecklist | งานย่อยของการ์ดติดตาม แต่ละข้อมีวันและสถานะติ๊ก |
| `work_events` | workEvents | บันทึกความคืบหน้า (วันที่ + ข้อความ) เพิ่มแถวใหม่ทุกครั้ง |
| `work_statuses` | workStatuses | ป้ายสถานะทีม ใช้ร่วมกันทั้งชีต |

`IssuedDocKind` (`ISSUED_DOC_KINDS` ใน `src/constants/sheets.ts`): `po` \| `pqt` \| `inv` \| `dn` \| `ivi` \| `bn` \| `rcpt` — แท็บคู่ `{kind}_documents` / `{kind}_document_lines`.

**หน้า `/history` vs แท็บ `price_history`:** route `/history` (`HistoryScreen`) เรียก `GET /api/sheets/history` ซึ่งอ่านแถวจาก `quotes_and_bills` (คอลัมน์ `stated_total`, `calculated_total`, `totals_match` ฯลฯ) ผ่าน `readHistoryTables` ใน `google-history.ts`. แท็บ `price_history` เป็นอีกแหล่ง — เก็บประวัติราคาต่อหน่วยหลังซิงก์ ใช้กับการเทียบราคาในฟีเจอร์อื่น ไม่ใช่รายการในหน้าประวัติบิล

**หน้า `/products`:** `GET /api/sheets/products` อ่าน `price_history` + `line_items` แล้ว `buildProductList` (`src/lib/sheets/product-list.ts`) คืนหนึ่งแถวต่อกลุ่มสินค้า (แถว `recorded_at` ล่าสุด + spec จากบรรทัดจับ). **ตระกร้าสินค้า** ไม่เก็บบนชีต — อยู่ `sessionStorage` ต่อบัญชี (`src/lib/product-cart.ts`); บันทึกชีตเมื่อผู้ใช้สร้างเอกสารออกจาก `PoForm` บนหน้าหลัก

**Legacy:** `sales_documents` / `sales_document_lines` ย้ายตาม `doc_kind` แล้ว — อย่าอ้างใน UI ใหม่ (`issued-doc-tabs.ts`, heal/migrate).

## ชีตชนิดเอกสารออก (`lnwcostSheetKind`)

นอกจาก **ชีตหลัก** ที่ผู้ใช้เชื่อม (มักชื่อ `ฐานข้อมูลรวม`) แอปอาจมี **สเปรดชีตแยกต่อ `IssuedDocKind`** (ทุกค่าใน `ISSUED_DOC_KINDS`):

| แหล่ง | เก็บอะไร |
|--------|----------|
| ชีตหลัก | เอกสารจับ + แท็บระบบ + อาจมีแท็บ `{kind}_documents` บางชนิด |
| ชีตชนิด (Drive `appProperties.lnwcostSheetKind`) | เฉพาะแท็บ `{kind}_documents` / `{kind}_document_lines` ของชนิดนั้น |

- **ค้นหา / เลือกชีตชนิด:** `findKindSpreadsheet`, `chooseIssuedKindSpreadsheetId` (`issued-kind-spreadsheet.ts`); ค้นเฉพาะชีตที่บัญชีเป็นเจ้าของ (`'me' in owners`); client จำรหัสต่อบัญชีใน `issued-kind-sheet-id.ts`
- **ให้ผู้ใช้เลือกชีตชนิดตอนสร้างเอกสาร:** `GET /api/sheets/kind-spreadsheet-picks` คืนชีตที่หัวคอลัมน์ตรงชนิดนั้น (`spreadsheetMatchesIssuedKindSchema` ตรวจอย่างเดียว ไม่ heal)
- **แคตตาล็อกรวม (UI `/documents`):** `readIssuedSalesDocumentsCatalog` — อ่านชีตหลัก + ทุก kind sheet แล้ว dedupe ตาม Drive file id (`google-issued-sales.ts`)
- **สร้างหรือ mirror แถวไปชีตชนิด:** `mirrorIssuedKindSpreadsheet`, `createIssuedKindSpreadsheet` (`google-workbook-core.ts` ผ่าน seam `google-workbook-internals.ts`)
- **ยกเลิกบันทึกใบเสนอราคาที่ลบแถว PO บนชีตหลัก:** `deleteOwnedDocuments` ลบแถวเดียวกันบนชีตชนิดใบสั่งซื้อด้วย
- **ติด/ซ่อมเครื่องหมายบนไฟล์ Drive:** `stampKindSpreadsheet`, `healKindSpreadsheetMarks` — API `POST /api/sheets/stamp-kind-marks` (เครื่องมือภายนอกที่ PATCH `appProperties` ไม่ได้ต้องเรียก route นี้)
- **เครื่องหมาย reconcile บริษัทบนชีตหลัก:** `appProperties.lnwcostReconcile` = `2` หมายความว่าเติมช่องที่อยู่ที่ว่างจากที่อยู่เดิมและซ่อมแท็บซ้ำของบริษัทแล้ว (`reconcile-mark.ts`) ค่า `1` ยังต้องเติมช่องที่อยู่แยกส่วน คนละคีย์กับ `lnwcostSheetKind`

โค้ดเอกสารออกควรเข้าผ่าน `src/lib/issued-doc/index.ts` และ `google-issued-sales` — ไม่ดึง `google.ts` ทั้งก้อน (ดู `docs/ARCHITECTURE.md` § Google Sheets modules).

## แท็บงาน Project (ไม่ใช่ `REQUIRED_TABS`)

ค่าใช้จ่ายที่กรอกเองจะบันทึกทีละแถว ก่อนส่งจะทำเครื่องหมาย `verifyBeforeRetry` ในร่างของแถวนั้น เมื่อได้รับผลสำเร็จจึงนำแถวนั้นออกจากร่าง หากผลไม่ชัดเจนให้ตรวจชีตก่อนส่งอีกครั้ง การเพิ่มแถวตรวจจำนวนแถวล่าสุด การลบและยกเลิกชุดตรวจค่าทุกคอลัมน์กับข้อมูลที่ผู้ใช้เห็น เมื่อมีฐานข้อมูลจะใช้ `sheet_mutation_locks` ระหว่างเขียนค่าใช้จ่าย

แท็บโปรเจกต์อยู่ในชีตแยกชื่อ `โปรเจกต์` (Drive `appProperties.lnwcostSheetKind = project`) ในโฟลเดอร์ `โปรเจกต์` (`lnwcostKind = project`) ไม่อยู่ในฐานข้อมูลรวม. API `/api/sheets/projects/**` ยังรับ `spreadsheetId` ของฐานข้อมูลรวม แล้ว `resolveProjectSpreadsheet` (`src/lib/sheets/project-workbook.ts`) หาหรือสร้างชีตโปรเจกต์ เปลี่ยนชื่อโฟลเดอร์และชีตที่ยังเป็น `โครงการ` เป็น `โปรเจกต์` และย้ายแท็บโปรเจกต์เดิมที่มีคู่ `__meta` ออกจากฐานข้อมูลรวม (คัดลอกแท็บค่าใช้จ่าย ตั้งชื่อ แล้วจึงลบต้นทางทั้งคู่). ชุดที่บันทึกล่าสุดจำใน `localStorage` (`lnwcost:project-expense-batch:`) เพื่อยกเลิกการบันทึกได้หลังโหลดหน้าใหม่.

ในชีตโปรเจกต์:

- แท็บค่าใช้จ่าย: หัวคอลัมน์ภาษาไทยใน `PROJECT_COST_HEADERS` (`src/constants/projects.ts`) — J `ยอดบวกเพิ่ม` (ยอดหลังบวก %), K `ส่วนที่บวกเพิ่ม`, O `% บวกเพิ่ม` ต่อแถว (แถวเก่าว่างได้ แอปคำนวณย้อนจากยอด); ชีตรุ่นเก่าที่หัว J เป็น `% บวกเพิ่ม` ถูกเขียนหัวแถวใหม่ตอนเปิดโปรเจกต์; แถบสรุปคิด Vat 7% ครั้งเดียว (ยอด J รวม Vat แล้ว)
- ไม่มีแท็บ `__meta` แล้ว: โปรเจกต์ = แท็บที่ A1 เป็นหัวคอลัมน์แรกของ `PROJECT_COST_HEADERS`; % ตั้งต้นของรายการใหม่ = % ของแถวล่าสุด; แท็บ `__meta` รุ่นเก่าถูกลบตอน resolve

กฎ: แถวค่าใช้จ่ายมาจาก `ProjectExpenseGrid` / `POST /api/sheets/projects/expense` เท่านั้น — **ไม่** ดึงจากซิงก์เอกสารจับ (ดู `CONTEXT.md` § Manual entry only, rule `project-expense-manual-only.mdc`).

เปลี่ยนชื่อโปรเจกต์: `PATCH /api/sheets/projects/item` เปลี่ยนชื่อแท็บในชีต และไฟล์ในโฟลเดอร์ Drive ที่ชื่อตรงกับชื่อเดิม (ไม่เปลี่ยนชื่อชีตหรือโฟลเดอร์ `โปรเจกต์`)

ฟังก์ชันช่วย: `isProjectCostTab`, `isProjectMetaTab`, `isSystemSheetTab` ใน `src/constants/projects.ts`.

## โมเดล client: เอกสารจับ

ไฟล์: `src/types/procurement.ts`

| ชนิด | ความหมาย |
|------|----------|
| `DraftDocument` | แบบร่างก่อนซิงก์ — หัว + `lines[]` |
| `DraftLine` | บรรทัดสินค้า (qty, unit, amount, ของแถม, VAT rate ฯลฯ) |
| `DocType` | `quote` \| `bill` (จับจากซัพพลายเออร์) |
| `VatMode` | `inclusive` \| `exclusive` \| `none` |
| `SourceKind` | `camera`, `image`, `pdf`, `xlsx`, `csv`, `document`, `manual` |

คำนวณเงิน: `src/lib/pricing-engine.ts` เท่านั้น — ผลลงคอลัมน์เช่น `effective_unit_price`, `calculated_total`, `totals_match` ตอนซิงก์. ชีตเก็บ `totals_match` เป็น `TRUE`/`FALSE`; `GET /api/sheets/history` ส่ง `totalsMatch` เป็น `"true"` เมื่อยอดตรง.

## คิว offline

`QueueRecord` ใน `src/lib/offline/db.ts`:

- `id`, `accountId`, `draft: DraftDocument`, `status`: `queued` \| `processing` \| `synced` \| `failed`
- `blob` / `previewBlob` สำหรับไฟล์ต้นทาง (thumbnail คงไว้หลังซิงก์ได้)
- เปิด review: `/review?id=...` → `review-screen.tsx`

ซิงก์สำเร็จ: `POST /api/sheets/sync` เขียน `quotes_and_bills` + `line_items` (+ อัปเดต suppliers/history ตาม pipeline). ก่อนเขียน ทุกร่างผ่าน `preflightCapturedDraft` (`src/lib/sheets/captured-draft-preflight.ts`) ซึ่งบล็อกเมื่อยอดไม่ตรงหรือข้อมูลขั้นต่ำไม่ครบ; นโยบายต่อจุดเรียกอยู่ใน `docs/ARCHITECTURE.md` § Workflow modules.

## เอกสารออกเอง vs จับ vs การซื้อ

```mermaid
flowchart LR
  subgraph captured [จับจากซัพพลายเออร์]
    Q[quotes_and_bills doc_type quote/bill]
    L[line_items]
    Q --> L
  end

  subgraph issued [ออกเอง]
    PO[po_documents]
    PQT[pqt_documents]
    OTH[inv / dn / ivi / bn / rcpt]
  end

  subgraph purchase [บันทึกการซื้อ]
    P[purchases]
    PL[purchase_lines]
    P --> PL
  end

  captured -.->|อาจสร้าง| purchase
  PO -->|ผู้ขาย| suppliers
  PQT -->|ลูกค้า| customers
  OTH -->|ลูกค้า| customers
```

- **Captured quote** (`doc_type: quote`) ≠ **PQT** (`doc_kind: pqt` ที่เราออก)
- **Issued PO** (`po_documents`) ≠ **Purchase** (`purchases` จากเอกสารจับ)
- PDF เอกสารออก: Google Drive + แถวในแท็บ `{kind}_documents` — รายการ `GET /api/sheets/issued-docs` ยกเลิก `DELETE /api/sheets/issued-docs`

## คีย์เชื่อมระหว่างแถว

| คีย์ | ใช้ระหว่าง |
|------|------------|
| `doc_id` | หัวเอกสาร ↔ `line_items` / บรรทัดเอกสารออก |
| `item_row_id` | ระบุบรรทัดภายในเอกสาร |
| `supplier_id` / `supplier_name` | ผู้ขาย — อัปเดตจากซิงก์หรือ PO |
| `customer_id` / `customer_name` | ลูกค้า — จาก PQT/inv ฯลฯ |
| `company_id` | บริษัทของเราบนเอกสารออก |
| `content_hash` | dedup เอกสารจับซ้ำ |

รายละเอียดคอลัมน์แต่ละแท็บ: export arrays ใน `src/constants/sheets.ts` (`QUOTE_HEADERS`, `LINE_HEADERS`, `SALES_DOC_HEADERS`, …).

## Consent และ ingest

`AiConsent` (`ocr`, `match`, `future`) — UI มักใช้สวิตช์เดียว (`isAiConsentOn`). Server OCR/AI extract ต้องมี consent ตาม `docs/OCR.md`.

ท่อไฟล์ → `DraftDocument`: `src/lib/capture-ingest.ts`, `parse/*`, `anydoc/*`, `ocr/*`.

## ถังขยะ

เมื่อยกเลิกการบันทึกเอกสารจับ ระบบใช้รหัสเอกสารที่ลบได้จริงและเก็บรหัสไฟล์ที่เกี่ยวข้องใน `snapshot.driveByDocId` การอ่านชีตไม่สำเร็จหรือไม่พบแถวไม่ใช่เหตุให้ย้ายไฟล์ไปถังขยะ ข้อมูลเก่าที่ไม่มีคู่รหัสจะใช้ไฟล์สำรองได้เฉพาะเมื่อมีเอกสารเดียวและไฟล์เดียว การกู้คืนจะแยกผลการคืนแถวในชีตออกจากคำเตือนเรื่องไฟล์ใน Drive

ยกเลิกแถวชีตและยกเลิกเอกสารที่ออกเอง: เก็บใน Postgres เมื่อมี `DATABASE_URL` มิฉะนั้น IndexedDB `sheet_trash` — กู้คืนภายใน 30 วัน (`/trash`, `/api/sheets/trash`, `/api/sheets/restore`). กู้คืนเอกสารออกเขียนกลับชีตหลักและชีตชนิดเอกสาร แล้วคืนไฟล์ PDF ใน Drive

## การรับของจาก PO

แท็บ `po_receipts` เก็บประวัติการรับแยกตาม `item_row_id` โดยเพิ่มแถวใหม่ทุกครั้ง พร้อมจำนวน หน่วย วันที่ (`received_date`) และบัญชีผู้บันทึก (`received_by`) และรหัสบัญชี (`received_by_sub`) จึงรองรับรับบางส่วนและตรวจย้อนหลังได้ โดยไม่แก้แถว PO ต้นฉบับ `receipt_type` แยก `goods` กับ `shipping`; ระบบเดาประเภทค่าขนส่งจากชื่อรายการและผู้ใช้เปลี่ยนประเภทก่อนบันทึกได้ ยอดค่าขนส่งแสดงแยกจากยอดรับสินค้า
