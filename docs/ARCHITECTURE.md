# Architecture (agent brief)

อ่านตามลำดับเมื่อเริ่มงานใหม่:

1. `PRODUCT.md` — ผู้ใช้ ข้อจำกัด โทน
2. `CONTEXT.md` — คำศัพท์โดเมน (ห้ามสับสน supplier vs company, quote จับ vs PQT ออก)
3. `docs/SPEC.md` — สัญญา implementation; footnote `[^g*]` จาก product grill **ชนะ** ข้อความหลักเมื่อขัด
4. `DESIGN.md` + `design-system/lnwcost/` — UI Operate mode
5. เอกสารนี้ — แผนที่โค้ดและข้อมูล

## Routes (shipped)

| Path | บทบาท |
|------|--------|
| `/` | จับเอกสาร, import stacks, quick compare, เปิด blank PO/PQT |
| `/review` | ตรวจยอดก่อนซิงก์ (`?id=` จากคิว) |
| `/history` | ประวัติราคาต่อหน่วยจากชีต |
| `/suppliers` | รายชื่อผู้ขายจากชีต |
| `/settings` | OAuth, ชีตที่เชื่อม, โฟลเดอร์ Drive, นำเข้าคอลัมน์, ตั้งค่าบริษัท |
| `/privacy`, `/terms` | ข้อความกฎหมาย (Read mode) |

เส้นทาง scaffold เดิม (`/capture`, `/compare`, `/queue`) ไม่ใช้แล้ว — ฟลูว์รวมที่ `/` ดู `.impeccable/surfaces/src-app-page-tsx.md`

## Client state

| Layer | ที่อยู่ | เก็บอะไร |
|-------|---------|----------|
| `useApp()` | `src/components/app-state.tsx` | session Google, spreadsheetId, consent, online |
| IndexedDB | `src/lib/offline/db.ts` | คิวซิงก์, companies (+ blob), issued PO/quote meta |
| sessionStorage | `src/lib/home-import-session.ts` | import stacks หน้าหลัก |
| localStorage | `linked-sheets`, prefs | รายชื่อชีตต่อ account, consent cache |

**Source of truth ของข้อมูลจัดซื้อ:** Google Sheet tabs ใน `src/constants/sheets.ts` (`TAB_NAMES`).

**Postgres (Neon, optional `DATABASE_URL`):** ผูก user ↔ spreadsheet เริ่มต้น, รายการ ban (`src/lib/db/`). ไม่แทนที่ชีตสำหรับ line items.

## Server surface

- **Auth:** `iron-session` + Google OAuth (`src/lib/security/`, `src/app/api/auth/*`)
- **Sheets API:** `src/lib/sheets/google.ts`, `heal.ts`, `rows.ts`, `mutate.ts` — self-heal แท็บ/คอลัมน์ตาม `REQUIRED_TABS`
- **Ingest:** `POST /api/extract` (รูป+consent), `POST /api/convert/document` (anydoc), client `parseTabular` สำหรับ xlsx/csv
- **OCR:** Vision/Paddle/Tesseract ตาม env และ consent — ไม่เก็บรูปถาวรบนเซิร์ฟเวอร์
- **Drive:** อัปโหลด PO/PQT PDF (`src/app/api/drive/*`)
- **Import:** `POST /api/import/preview|commit|full` — นำเข้าคอลัมน์จากชีต/ไฟล์ใน settings
- **Sync:** `POST /api/sheets/sync` และ endpoints เฉพาะ (companies, catalog, purchase, issued-doc, ฯลฯ)

รายการ route เต็ม: `src/app/api/**/route.ts`. แผน rename scaffold: `docs/ROUTE_MAP.md`.

## Modules agents touch often

| Concern | Entry |
|---------|--------|
| ราคา VAT ของแถว | `src/lib/pricing-engine.ts` (+ tests) |
| แบบร่างเอกสาร | `src/types/procurement.ts`, `src/lib/draft-schema.ts` |
| จับไฟล์ | `src/lib/capture-ingest.ts`, `home-import-stack.tsx` |
| ออก PO/PQT | `src/lib/po/*`, `src/components/po-editor.tsx`, `sheets/build-issued-doc.ts` |
| บริษัทเรา | `src/lib/companies/*`, `company-settings.tsx` |
| ชีตแท็บ/หัวคอลัมน์ | `src/constants/sheets.ts` |
| ลบถาวรใน UI | ต้อง `ConfirmDialog` — `.cursor/rules/confirm-before-delete.mdc` |

## Invariants (อย่าทำลาย)

- คำนวณเงินและราคาต่อหน่วย: **TypeScript เท่านั้น** ไม่ส่งให้ AI (`[^g5]` ใน SPEC)
- ซิงก์ชีต: บล็อกเมื่อ `total_mismatch`
- รูปบิล: ประมวลผลใน memory ไม่ persist บนดิสก์เซิร์ฟเวอร์
- ข้อความ UI: ภาษาไทย; copy ผ่าน humanizer rule เมื่อแก้ prose
- UI หน้า Operate: Impeccable + glass tokens — ไม่ใช้ Stageshow แทน component จริง

## Tests & quality

```bash
npm test          # vitest — pricing-engine, sheets, import, ฯลฯ
npm run lint
npm run impeccable:detect
```

## Open product items

ดู `PRODUCT.md` § Open decisions และท้าย `docs/SPEC.md` (ผู้ให้บริการ AI, freemium หลัง pilot).