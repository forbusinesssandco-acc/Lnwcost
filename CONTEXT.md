# Lnwcost

**Agents:** คำศัพท์ในไฟล์นี้เป็น canonical ก่อนตั้งชื่อ UI/API/คอลัมน์ชีต — ดัชนี `docs/README.md`; route/API + **เลเยอร์ชีต** `docs/ARCHITECTURE.md` § Google Sheets modules; แท็บชีต คิว ชีต `lnwcostSheetKind` → `docs/DATA_MODEL.md`; pitfalls `AGENTS.md`

โดเมนหลัก: จัดซื้อ SME ไทย — จับเอกสารราคา (บิล/ใบเสนอราคา), คำนวณราคาต่อหน่วยที่เทียบกันได้, ซิงก์ลง Google Sheet และออกเอกสารสั่งซื้อ/ใบเสนอราคาขายเมื่อต้องการ

## Documents (เอกสารจับ)

**Captured document**:
เอกสารที่นำเข้าจากกล้อง ไฟล์ หรือกรอกมือ ก่อนซิงก์ — โมเดล `DraftDocument` ใน `src/types/procurement.ts`
_Avoid_: Bill (เมื่อหมายถึงเอกสารที่ออกเอง), Receipt

**Quote (จับ)**:
ใบเสนอราคาจากผู้ขาย (`docType: "quote"`) ใช้เทียบราคาและบันทึกประวัติ
_Avoid_: PQT (ใช้คำนี้เฉพาะใบที่เราออกเอง)

**Bill (จับ)**:
บิล/ใบแจ้งหนี้จากผู้ขาย (`docType: "bill"`)
_Avoid_: Invoice (ภาษาอังกฤษในชีตใช้ `quotes_and_bills` รวมทั้งสองประเภท)

**Review (ตรวจยอด)**:
ขั้นตอนแก้บรรทัด VAT ส่วนลด และยอดรวมก่อนซิงก์ — เส้นทาง `/review`
_Avoid_: Quick Review (เป็นแผงย่อย ไม่ใช่ชื่อเส้นทาง)

## Pricing

**Effective unit price**:
ราคาต่อหน่วยมาตรฐานหลัง VAT ของแถว ของแถม ส่วนลดท้ายบิล และหน่วย — ผลจาก `pricing-engine.ts` เท่านั้น (ไม่ใช้ AI)
_Avoid_: Unit price ดิบบนเอกสาร (printed unit price)

**VAT mode**:
`inclusive` | `exclusive` | `none` — กำหนดท่อคำนวณยอดก่อน/หลัง VAT

**Totals match (`canSync`)**:
ยอดคำนวณต้องตรง `stated_total` ของเอกสาร มิฉะนั้นห้ามซิงก์ (`total_mismatch`). บนชีตคอลัมน์ `totals_match` เป็น string (`"true"` เมื่อตรง — UI อื่นต้องไม่ตีความ loose)

**Bill history screen (`/history`)**:
รายการเอกสารจับที่ซิงก์แล้ว แสดงยอดบิลเทียบยอดคำนวณ — อ่านจากแท็บ `quotes_and_bills` ผ่าน `GET /api/sheets/history` (`readHistoryTables`)
_Avoid_: สับกับแท็บ `price_history` (ประวัติราคาต่อหน่วยจากท่อซิงก์), สับกับ `/suppliers` (มุมมองซัพพลายเออร์)

**Price history tab (`price_history`)**:
แถวประวัติราคาต่อหน่วยหลังซิงก์ — เติมจากท่อเขียนชีต ใช้เทียบราคาและคัดลอกแถว ไม่ใช่ข้อมูลที่ `/history` โหลด
_Avoid_: สับกับ route `/history`, สับกับ quick compare ที่ยังไม่ซิงก์

**Products screen (`/products`)**:
รายการสินค้าหนึ่งแถวต่อกลุ่ม (`match_key` หรือชื่อ+spec) จากแท็บ `price_history` เลือกแถว `recorded_at` ล่าสุด ดึง spec จาก `line_items` ผ่าน `buildProductList` (`src/lib/sheets/product-list.ts`) และ `GET /api/sheets/products`
_Avoid_: สับกับ `/history`, สับกับแคตตาล็อก `GET /api/sheets/catalog` (สำหรับเลือกใน `PoForm`)

**Product cart (ตระกร้าสินค้า)**:
รายการชั่วคราวต่อ `accountId` ใน `sessionStorage` (`src/lib/product-cart.ts`, `use-product-cart.ts`) — ไม่ใช่แท็บบนชีต ผู้ใช้เปิดเอกสารออกเปล่าจากหน้าหลัก (`buildPoLaunchFromProductCart` ใน `product-cart-launch.ts`) แล้วค่อยบันทึกลงชีต/Drive ตามฟลูว์ `PoForm` ปกติ
_Avoid_: ซิงก์ตระกร้าอัตโนมัติ, ใส่ตระกร้าลง `quotes_and_bills`

## Parties

**Supplier (ผู้ขาย)**:
คู่ค้าที่ขายให้เรา — แท็บ `suppliers` สร้าง/อัปเดตจากเอกสารที่จับ และจาก PO ที่ออก (`counterparty_role` = vendor)

**Supplier label (UI/PDF เท่านั้น)**:
แสดงคำว่า **ซัพพลายเออร์** แทน คู่ค้า/ลูกค้า/ผู้ขาย — `SUPPLIER_LABEL` ใน `src/constants/supplier-display.ts` (ไม่เปลี่ยนชื่อแท็บ/API `customers`/`suppliers`)

**Customer (ลูกค้า)**:
คู่ค้าที่เราขายให้ — แท็บ `customers` สำหรับเอกสารออกที่ไม่ใช่ PO (`pqt` | `inv` | `dn` | `ivi` | `bn` | `rcpt`)

**Company (บริษัทของเรา)**:
นิติบุคคลผู้ซื้อที่ใช้ตั้งค่าในแอป (โลโก้ ลายเซ็น ที่อยู่) สำหรับออกเอกสารครบ `ISSUED_DOC_KINDS` — IndexedDB + แท็บ `companies`
_Avoid_: Account (หมายถึงบัญชี Google), Organization

**Company load (ตั้งค่า vs ตัวแก้ไขเอกสาร)**:
`loadSettingsCompanies` — ตั้งค่า: แสดงจากเครื่องเร็ว, ดึงชีต, reconcile ครั้งเดียวต่อเซสชัน. `loadEditorCompanies` — `PoForm`: ดึงชีตอย่างเดียว; ช่องเลือกบริษัทว่างจนดึงเสร็จ (`companiesFieldReady`) แม้ state ภายในจะได้รายการจาก `onRows` กลางทาง

## Issued documents (ออกเอง)

**PO (ใบสั่งซื้อ)**:
เอกสารที่เราออกให้ผู้ขาย (`doc_kind: "po"`) — แท็บ `po_documents` / `po_document_lines`
_Avoid_: Captured bill, Purchase (`purchases` / `purchase_lines`)

**Purchase (การซื้อ)**:
รายการซื้อที่ผูกกับเอกสารที่จับ — แท็บ `purchases` / `purchase_lines`
_Avoid_: Issued PO (`po_documents`)

**PQT / Sales document (ใบเสนอราคาขาย)**:
เอกสารที่เราออกให้ลูกค้า (`doc_kind: "pqt"`) — แท็บ `pqt_documents` / `pqt_document_lines`
_Avoid_: Captured quote จากผู้ขาย, `sales_documents` (แท็บเดิมที่ย้ายตาม `doc_kind` แล้ว)

**Issued doc kinds (`doc_kind`)**:
`po` | `pqt` | `inv` | `dn` | `ivi` | `bn` | `rcpt` — แท็บ `{kind}_documents` / `{kind}_document_lines` ป้าย UI จาก `ISSUED_DOC_KIND_LABEL` ใน `src/lib/po/issued-doc-labels.ts` (`inv` = ใบกำกับภาษี, `dn` = ใบส่งสินค้า)
_Avoid_: `sales_documents` / `sales_document_lines`

**Issued documents screen (`/documents`)**:
รายการเอกสารที่ออกเองจากชีต + ลิงก์ Google Drive; ยกเลิกผ่าน `ConfirmDialog` + API `issued-docs`

**Device save (บันทึกลงเครื่อง)**:
บันทึก PDF/PNG ของเอกสารออกลงโฟลเดอร์บนเครื่อง เมื่อเปิดแอปที่ localhost — `/api/device/*`

## Workflow on home

**Import stack**:
กลุ่มเอกสารบนหน้าหลักที่รอซิงก์ชุดเดียวกัน — `sessionStorage` คีย์ `lnwcost:home-import-queue` (`src/lib/home-import-session.ts`)

**บันทึกลงชีตจากกลุ่มนำเข้า** (`home-import-stack` + `src/lib/import-save-target.ts`):
ก่อนยืนยัน ระบบหาชีตที่ schema ตรง — ชีตที่ใช้อยู่ (ถ้าตรง) → ชื่อ `ฐานข้อมูลรวม` → ชีตแรกที่ตรง; ถ้ามี ≥2 ชีตตรง ให้เลือกใน overlay; ถ้าไม่มีเลย สร้างหรือรับชีต `ฐานข้อมูลรวม` แล้วเปิด `ConfirmDialog` พร้อมชื่อชีตจริง

**Quick compare**:
เทียบราคาต่อหน่วยแบบเร็วใน overlay ไม่จำเป็นต้องซิงก์ทันที อาจเก็บแถวลงคิว offline ได้

**Offline queue**:
รายการจับที่รอซิงก์ แยกตาม `accountId` Google ใน IndexedDB (`src/lib/offline/db.ts`)
_Avoid_: Import stack (เป็น UI grouping บนหน้าหลัก)

## Project expense (แท็บงาน)

**Project cost tab**:
แท็บชื่อโปรเจกต์ใน Google Sheets (`PROJECT_COST_HEADERS`) บันทึกค่าใช้จ่ายงาน — อยู่ในชีตแยกชื่อ `โปรเจกต์` โปรเจกต์ละหนึ่งแท็บ (ไม่มีแท็บ `__meta` แล้ว; % บวกเพิ่มเก็บต่อแถว) เส้นทาง `/projects`

**Manual entry only**:
แถวในแท็บงานต้องมาจากผู้ใช้กรอกใน `ProjectExpenseGrid` (`POST /api/sheets/projects/expense`) เท่านั้น — **ห้าม** คัดลอกหรือซิงก์จากเอกสารจับ (quotes/lines), คิวอัปโหลด, หรือ `POST /api/sheets/sync`
_Avoid_: เติมแถวอัตโนมัติเมื่อบันทึกบิล, `activeProjectTab`, `projectTab` ใน sync body, `buildProjectCostRows` ในท่อเขียนชีต (ใช้ในเทสเท่านั้น)

## Data authority

**Sheet (ชีตหลัก)**:
Google Spreadsheet ที่ผู้ใช้เชื่อม — แหล่งความจริงของ quotes, lines, suppliers, history, ฯลฯ
ดาวน์โหลดสำเนา `.xlsx` ได้จากตั้งค่า (`GET /api/sheets/export-xlsx`) — ไฟล์นั้นเป็นสำเนา ไม่ใช่แหล่งความจริง

**Goods watch (ติดตามงาน)**:
รายการบนแท็บ `goods_watch` แสดงที่ `/work` — จากเอกสารออกทุกชนิด เอกสารจับ หรืองานที่พิมพ์เอง พร้อมงานย่อยและบันทึกความคืบหน้า

**Linked sheets**:
ผู้ใช้หนึ่งบัญชี Google ผูกได้หลายสเปรดชีต เลือกตัวที่ active สำหรับซิงก์ (ชีตหลัก — มัก `ฐานข้อมูลรวม`)

**Kind spreadsheets (ชีตชนิดเอกสารออก)**:
สเปรดชีตแยกต่อ `IssuedDocKind` (`po`, `pqt`, …) ติดเครื่องหมาย Drive `lnwcostSheetKind` — แคตตาล็อก `/documents` รวมจากชีตหลัก + ชีตชนิด; รายละเอียด `docs/DATA_MODEL.md` § ชีตชนิดเอกสารออก
_Avoid_: สับสนกับชีตหลักที่เก็บ quote/bill จับ — kind sheet เก็บเฉพาะแท็บ `{kind}_documents` / `{kind}_document_lines`

**Account (บัญชี Google)**:
การลงชื่อ OAuth สลับบัญชีโหลดคิวและชีตของบัญชีนั้น

## Pilot

**4 Engineering Solution**:
บริบทนำร่องจริง (โดเมนเสริมของลูกค้า ไม่ใช่การเปลี่ยนชื่อแอปจาก Lnwcost) — ดู `[^g1]` ใน `docs/SPEC.md`