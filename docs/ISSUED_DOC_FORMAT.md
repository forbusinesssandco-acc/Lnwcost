# รูปแบบเอกสารออก (Issued document format)

เอกสารนี้อธิบาย **การตั้งค่ารูปแบบเอกสารที่ออกเอง** (PO, PQT, ใบกำกับภาษี, ใบส่งสินค้า, ใบแจ้งหนี้, ใบวางบิล, ใบเสร็จ): ข้อมูลที่ผู้ใช้ตั้งในแอป, สัญญาโค้ด, ท่อ PDF ตัวอย่าง และเลย์เอาต์ PDF จริง

อ่านคู่กับ [`CONTEXT.md`](../CONTEXT.md) (คำศัพท์ captured vs issued, PQT ≠ ใบเสนอราคาจับ), [`docs/DATA_MODEL.md`](DATA_MODEL.md) (แท็บ `{kind}_documents`), และ **สัญญาพฤติกรรม** [`docs/SPEC.md`](SPEC.md) § 4.5 (+ ฟุตโน้ต `[^g23]` เมื่อขัดกับเนื้อหาอื่น)

กฎ Cursor ที่เกี่ยวข้อง (รายละเอียด diff): `.cursor/rules/company-issued-doc-profile.mdc`, `.cursor/rules/issued-doc-format-preview.mdc`

---

## ผู้ใช้ตั้งค่าที่ไหน

| พื้นที่ | Route / คอมโพเนนต์ | เก็บอะไร |
|--------|---------------------|----------|
| โปรไฟล์บริษัท (ข้อความ/รูป) | `/settings` → `company-settings.tsx` | ชื่อ ที่อยู่ ธนาคาร พร้อมเพย์ เงื่อนไข PQT ฯลฯ — คีย์ใน `COMPANY_PROFILE_FORM_TEXT_KEYS` / `COMPANY_PROFILE_FORM_BLOB_KEYS` |
| **รูปแบบเอกสาร** (เลขที่ + เลย์เอาต์ + ตัวอย่าง) | `/settings` → `issued-doc-formats-panel.tsx` | `docNumberRules`, `issuedDocLayout` — คีย์ใน `COMPANY_PROFILE_FORMAT_PANEL_KEYS` เท่านั้น **ห้าม** ย้ายเลขที่เอกสารเข้าฟอร์มบริษัท |
| แก้ไขเอกสารจริง | `po-editor.tsx` + `po-editor-lines.tsx` | ค่าต่อฉบับ (ลูกค้า, บรรทัด, หมายเหตุ, ใบรวมในใบวางบิล ฯลฯ) |

**ช่องบริษัทใน PoForm (`#po-company`):** โหลดผ่าน `loadEditorCompanies` — ระหว่างดึงชีตไม่แสดงข้อความในช่อง (ว่าง); โหลดครบแล้วค่อยแสดง `legalName` และให้เปลี่ยนบริษัทได้. state ภายใน (เลขที่เอกสาร, พรีวิว) อาจใช้รายการจาก `onRows` ก่อนหน้านั้นได้

บล็อบใน IndexedDB/local (โลโก้, ลายเซ็น, QR พร้อมเพย์) ไม่ซิงก์ชีตเต็ม — ดู `company-settings` / `store.ts`

---

## ชนิดเอกสาร (`IssuedDocKind`)

นิยามรายการ: `ISSUED_DOC_KINDS` ใน `src/constants/sheets.ts`

| `kind` | ป้าย UI (`ISSUED_DOC_KIND_LABEL`) | `docTitle` บน PDF | Editor mode (`sales-doc-mode.ts`) |
|--------|-----------------------------------|-------------------|-------------------------------------|
| `po` | ใบสั่งซื้อ | ใบสั่งซื้อ | `po` |
| `pqt` | ใบเสนอราคา (ออกเอง — **ไม่ใช่** quote จับ) | ใบเสนอราคา | `quote` |
| `inv` | ใบกำกับภาษี | ใบกำกับภาษี | `tax-invoice` |
| `dn` | ใบส่งสินค้า | ใบส่งสินค้า | `delivery-note` |
| `ivi` | ใบแจ้งหนี้ | ใบแจ้งหนี้ | `invoice` |
| `bn` | ใบวางบิล | ใบวางบิล | `billing` |
| `rcpt` | ใบเสร็จรับเงิน | ใบเสร็จรับเงิน | `receipt` |

`SALES_DOC_EDITOR[mode]` เป็นแหล่งป้าย party, วันที่รอง, ป้ายลายเซ็น, `partyLayout` (`purchase` = PO ฝั่งซัพพลายเออร์, `sales` = ลูกค้า)

---

## ส่วนหัว/ท้ายต่อชนิด (`ISSUED_DOC_FIELDS`)

แหล่งความจริง: `src/lib/po/issued-doc-fields.ts` — ใช้ผ่าน `issuedDocFields(kind)` ใน editor, PDF, ตัวอย่าง

| Flag | ความหมาย |
|------|-----------|
| `customerReferenceNo` | อ้างอิง / PO ลูกค้า |
| `documentCopyLabel` | ต้นฉบับ/สำเนา (ใบกำกับภาษี) |
| `paymentTerms` | เงื่อนไขการชำระในฟอร์ม/PDF |
| `secondaryDate` | วันที่รอง (กำหนดส่ง / ชำระ ฯลฯ) |
| `includeVatToggle` | เปิด VAT ในตารางและยอดรวม |
| `linePricing` | คอลัมน์ราคา/ส่วนลด/จำนวนเงิน |
| `paymentBlockPdf` | บล็อก «ช่องทางชำระเงิน» + QR ใน PDF |
| `whtAmount` | หัก ณ ที่จ่าย / ยอดรับสุทธิ |

| kind | ref | copy | pay terms | 2nd date | VAT | ราคาบรรทัด | ชำระ PDF | WHT |
|------|:---:|:----:|:---------:|:--------:|:---:|:----------:|:--------:|:---:|
| po | ✓ | — | ✓ | ✓ | ✓ | ✓ | — | — |
| pqt | ✓ | — | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| inv | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ |
| dn | ✓ | — | — | ✓ | — | — | — | — |
| ivi | ✓ | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| bn | ✓ | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| rcpt | ✓ | — | — | ✓ | ✓ | ✓ | — | — |

กรองค่าก่อน PDF/ชีต: `gateIssuedDocDocumentFields` ใน `issued-doc-document-fields.ts` (อย่าส่งฟิลด์ที่ปิดตาม flags)

---

## เลย์เอาต์ธีม (`issuedDocLayout`)

แหล่งความจริง: `src/lib/po/issued-doc-layouts.ts`

- ชุดที่ใช้ได้: `ISSUED_DOC_LAYOUT_IDS` = `["classic"]` เท่านั้น (มาตรฐาน — โลโก้ซ้าย, ชื่อเอกสารขวา, party สองคอลัมน์)
- รหัสเก่า (`sunset`, `emerald`, `formal`) → `normalizeIssuedDocLayoutId` แมปเป็น `classic`
- ค่าที่กระทบ PDF: `margin`, `logoHeight`, `accent`, `headerRule`, `tableHeaderFill`, `tableGrid`, `partyFill`

บันทึกใน `CompanyRecord.issuedDocLayout`; ส่งเข้า `PoDocumentInput.issuedDocLayout` → `buildPurchaseOrderPdf`

---

## กฎเลขที่เอกสาร

- โครงสร้าง: `CompanyDocNumberRules` / `doc-number-rules.ts` (prefix, formula, seqPad, issuerName ต่อ kind)
- UI: `CompanyDocNumberRulesModal` จากแผงรูปแบบเอกสาร
- ตัวอย่าง PDF ใช้ `formatDocNumberFromRule(..., ISSUED_DOC_FORMAT_PREVIEW_DATE, 1)` — วันที่ตัวอย่างคงที่ `2026-12-01` ใน `issued-doc-format-preview.ts`

---

## ท่อ PDF

```text
PoDocumentInput (+ gate + poCompanyForPdf)
        │
        ├─► buildPurchaseOrderPdf          ← เอกสารจริง / export
        │         pdf.ts (pdf-lib + Sarabun)
        │
        └─► buildBlankIssuedDocPreviewPdf  ← ตัวอย่างรูปแบบใน settings
                  blank-preview-pdf.ts → buildPurchaseOrderPdf
```

ฟอนต์: `public/fonts/Sarabun-Regular.ttf` (`loadPoFont`)

ไฟล์สำคัญอื่น: `issued-doc-preview-pdf.ts` (พรีวิวจาก editor), `po-company-for-pdf.ts`, `signature-slots.ts`, `resolveSignatureSlots`

---

## โครงสร้างแนวตั้งหน้า PDF (`pdf.ts`)

ลำดับโดยประมาณ (หน้าแรก):

1. **Header แยก** (`drawHeaderSplit`): โลโก้ + ข้อมูลบริษัทซ้าย; ชื่อเอกสาร + **เมตาขวา** (เลขที่ / วันที่ / อ้างอิง / เล่มที่) — ป้ายกับค่าจัด **สองคอลัมน์** ชิดขวา (`docMetaRightEntries` / `drawDocMetaRight`)
2. **บล็อกคู่สัญญา** (`drawParties`): กล่องสองคอลัมน์ — ซ้ายลูกค้า/ซัพพลายเออร์, ขวาผู้ติดต่อ/วันที่/เงื่อนไข; ใบวางบิลมีเครดิต + วันนัดรับเช็ค (ไม่ซ้ำโทร/อีเมลขวา); แถวที่ค่าว่างถูกตัดออก
3. **ใบวางบิล**: `drawBillingIncludedInvoices` — หนึ่งใบแจ้งหนี้ = บรรทัดสรุป, หลายใบ = ตาราง
4. **เรื่อง** (PQT): `drawProjectTitle`
5. **ตารางบรรทัด**: คอลัมน์ตามชนิด (`COLS` / `TAX_INVOICE_COLS` / `DELIVERY_NOTE_COLS`); แบ่งหน้ากลางตารางเมื่อจำเป็น
6. **ท้ายหน้า** (ไม่ใช่ใบส่งสินค้าแบบไม่มีราคา):
   - ยอดรวม (`buildTotalRows` — มาตรฐาน VAT/WHT ตาม `salesWhtDoc`)
   - บล็อกชำระเงิน + QR (`paymentBlockPdf`)
   - หมายเหตุ
7. **ลายเซ็น** (`footerSlots` / 3 ช่อง): ป้าย + เส้น + รูปลายเซ็น + วันที่ — วันที่ (`signedDate`) แก้ได้เฉพาะช่องที่ `isUserEditableSignatureSlot`; ช่องคู่ค้า (`isCounterpartySignatureSlot`) ไม่รับอัปโหลดรูปหรือวันที่จากแอป (`signature-slots.ts`). ใบกำกับภาษีใช้สองช่อง (payload เก่าสามช่องถูกตัดให้เหลือสอง)

ชนิดที่ **ไม่มี** `paymentBlockPdf`: PO, ใบกำกับภาษี (ไม่มีบล็อกชำระบน PDF), ใบส่งสินค้า, ใบเสร็จ — แถวลายเซ็น **ลอยลงชิดขอบล่างที่พิมพ์ได้** เมื่อยังมีที่ว่าง (`signatureSeatY` ใน `pdf.ts`), ไม่ชิดตาราง; ถ้าเนื้อหายาวจนชิดล่าง ใช้ระยะห่างขั้นต่ำหรือแตกหน้า

### การแบ่งหน้า (หลักการผลิตภัณฑ์)

- **ไม่บังคับหน้าเดียว** — แบ่งหลายหน้าเมื่อเนื้อหาจริงล้น
- **อย่าแตกหน้าเปล่าโดยไม่จำเป็น**: ความสูงสำรองท้าย (`paymentAndRemarksReserveHeight`, `totalsSectionReserveHeight`) mirror การวาดจริง (QR ขนานข้อความชำระเงิน หมายเหตุอยู่ใต้คอลัมน์ซ้าย)
- หน้าต่อเนื่อง: `newPage` + หัวย่อ (`drawHeaderContinuation`) + หัวตารางซ้ำ

---

## ตัวอย่างรูปแบบและ thumbnail

ผู้ใช้เห็นเป็น PDF / ภาพย่อในแผงรูปแบบและ rail — สร้างจาก `buildIssuedDocFormatPreviewBlob` → `buildBlankIssuedDocPreviewPdf`

### แคช (ต้องสอดคล้องกัน)

| ชั้น | ไฟล์ |
|------|------|
| `issuedDocFormatPreviewRevision(company)` + `ISSUED_DOC_FORMAT_PREVIEW_LAYOUT_REV` | `issued-doc-format-preview.ts` |
| IndexedDB PDF | `issued-doc-format-preview-store.ts` (`layoutRev`) |
| localStorage thumb | `issued-doc-format-preview-local.ts` |
| memory Map + raster | `issued-doc-format-preview.ts`, `thumbnail-cache.ts` |
| warm / prune | `issued-doc-format-preview-warm.ts`, `purgeIssuedFormatPreviewStore` |

### เมื่อไหร่ต้อง bump

| เปลี่ยนอะไร | ทำอะไร |
|-------------|--------|
| เลย์เอาต์/template PDF (`pdf.ts`, `blank-preview-pdf.ts`, layouts, modes) | เพิ่ม/เปลี่ยน **`ISSUED_DOC_FORMAT_PREVIEW_LAYOUT_REV`** |
| ฟิลด์บริษัทใหม่ที่ปรากฏในตัวอย่างทุกชนิด | เพิ่มใน **`issuedDocFormatPreviewRevision`** |
| แคชเก่าค้าง | `purgeIssuedFormatPreviewStore` หลัง warm / โหลดแผง |

ค่าปัจจุบันของ layout rev ดูที่ `export const ISSUED_DOC_FORMAT_PREVIEW_LAYOUT_REV` ใน `issued-doc-format-preview.ts`

### ข้อมูลตัวอย่างต่อ kind (`blank-preview-pdf.ts`)

- บรรทัดตัวอย่าง: PQT/DN/IVI/BN ใช้ `PQT_PREVIEW_LINES`; INV ใช้ `TAX_PREVIEW_LINES`; PO สามแถวว่าง
- BN: `billingIncludedInvoices` หนึ่งแถว, `creditTerms`, `checkPickupDate`
- บล็อกชำระเงิน: โลโก้/QR จากบริษัทเมื่อ `paymentBlockPdf`

---

## ดัชนีไฟล์ (แก้รูปแบบมักต้องแตะ)

| หน้าที่ | Path |
|--------|------|
| วาด PDF | `src/lib/po/pdf.ts` |
| ตัวอย่าง settings | `src/lib/po/blank-preview-pdf.ts`, `src/lib/po/build-issued-doc-format-preview-blob.ts` |
| Flags ต่อชนิด | `src/lib/po/issued-doc-fields.ts` |
| กรองฟิลด์ต่อใบ | `src/lib/po/issued-doc-document-fields.ts` |
| โหมด editor + ป้าย | `src/lib/po/sales-doc-mode.ts`, `issued-doc-labels.ts` |
| เลย์เอาต์ธีม | `src/lib/po/issued-doc-layouts.ts` |
| Revision / แคช | `src/lib/po/issued-doc-format-preview*.ts` |
| UI ตั้งค่า | `src/components/issued-doc-formats-panel.tsx` |
| Editor | `po-editor-entry.tsx` เปิด `PoForm` ใน `po-editor.tsx` (ทุกชนิดเอกสารออก) + `po-editor-lines.tsx` |
| สัญญาโปรไฟล์ | `src/lib/companies/company-profile-contract.ts` |
| สังเคราะห์ payload ชีต | `src/lib/po/issued-doc-sheet-payload.ts`, `src/lib/sheets/build-issued-doc.ts` |

---

## เช็กลิสต์เมื่อเปลี่ยนรูปแบบ

**ฟิลด์บริษัท (ฟอร์ม settings ด้านบน)** — ตาม `company-issued-doc-profile.mdc` § ตารางโปรไฟล์

**`ISSUED_DOC_FIELDS` / PDF / editor**

1. `issued-doc-fields.ts`
2. `po-editor.tsx` + `gateIssuedDocDocumentFields`
3. `pdf.ts` + `blank-preview-pdf.ts`
4. `sales-doc-mode.ts` (ทุก kind ใน `ISSUED_DOC_KINDS`)
5. bump `ISSUED_DOC_FORMAT_PREVIEW_LAYOUT_REV` ถ้าเปลี่ยนหน้าตา PDF
6. เทส: `issued-doc-fields.test.ts`, `issued-doc-format-preview*.test.ts`, `pdf-issued-kinds.test.ts`, `pdf-party-layout.test.ts`

**เลย์เอาต์ / การทับซ้อน**

- เงื่อนไขใต้ party ใช้ `partyFooterBaselineAfterStack`; เทส `partyFooterClearsStackInk`
- ความสูงท้ายหน้าคำนวณจาก `wrap` / `compactPairLineCount` ไม่ใช้ค่าคงที่สั้นกว่าที่วาด

---

## เทสที่เกี่ยวข้อง

```bash
npm test -- src/lib/po/issued-doc-fields.test.ts src/lib/po/issued-doc-format-preview.test.ts src/lib/po/pdf-issued-kinds.test.ts src/lib/po/pdf-party-layout.test.ts
```

`pdf-issued-kinds.test.ts`: แต่ละ kind สร้าง PDF ตัวอย่างได้; เคสห้าบรรทัด + ท้ายหน้าไม่แตกหน้าเปล่าโดยไม่จำเป็น; ใบวางบิลหนึ่งใบแจ้งหนี้รวมบรรจุในหนึ่งหน้าเมื่อพอดี