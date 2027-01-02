# รายการข้อมูลส่วนบุคคล (ตรวจจากโค้ด)

เอกสารนี้ให้ผู้ตรวจสอบภายนอกไล่ยืนยันได้ว่าแอปเก็บเฉพาะข้อมูลที่จำเป็นต่อบริการ ไม่เก็บรหัสผ่าน และไม่ถือสำเนาถาวรของเนื้อหาจัดซื้อบนเซิร์ฟเวอร์ (เมื่อเปิดฐานข้อมูล: เมตาดาต้าบัญชี และแถวที่ผู้ใช้ยกเลิกซึ่งเก็บในถังขยะ 30 วัน)

นโยบายผู้ใช้: [`/privacy`](../src/app/privacy/page.tsx) (ข้อความใน `src/components/legal/privacy-prose.tsx`)

## สิ่งที่ระบบไม่เก็บ

| รายการ | วิธีตรวจ |
|--------|---------|
| รหัสผ่าน Google / รหัสผ่านแอป | ไม่มีฟอร์มรหัสผ่าน — ล็อกอินผ่าน OAuth เท่านั้น (`src/app/api/auth/google/route.ts`, `callback/route.ts`) |
| บัตรเครดิต | ไม่มีฟอร์มรับบัตร |
| เลขประจำตัวในเอกสารจัดซื้อ | เลขผู้เสียภาษีของบริษัทเราและซัพพลายเออร์อยู่บนชีตและโปรไฟล์บริษัท ไม่มีฟอร์ม “บัตรประชาชน” แยก |
| สำเนาไฟล์จัดซื้อถาวรบนดิสก์เซิร์ฟเวอร์ | คำขออ่านเอกสารประมวลผลในหน่วยความจำ; Paddle OCR (รูปจาก `/api/ocr/paddle` และหน้า PDF จาก `paddle-document` / `convertWithPaddlePdf`) เขียนชั่วคราวใน `tmpdir` แล้วลบใน `finally` (`paddle-server.ts`, `paddle/route.ts`). ข้อยกเว้นเมื่อเปิดแอปบนเครื่องตัวเอง: `POST /api/device/save-pdf` เขียน PDF/PNG ลงโฟลเดอร์ที่ผู้ใช้เลือก (`writePdfToLocalFolder`) |
| เนื้อหาบรรทัด/ราคาใน log มาตรฐาน | `logDone` บันทึกแค่ `requestId`, `route`, `status` (`src/lib/security/guard.ts`) |

## ข้อมูลที่เก็บ (จำเป็นต่อบริการ)

### 1. คุกกี้ HttpOnly (เข้ารหัสด้วย `SESSION_SECRET`)

นิยาม: `src/lib/security/session.ts`, `src/lib/legal/terms-acceptance.server.ts`

| ชื่อ | เนื้อหา | อายุโดยประมาณ |
|-----|---------|----------------|
| `lnwcost_session` | Google `sub`, อีเมล, ชื่อ, OAuth `accessToken` / `refreshToken`, หมดอายุโทเคน | 30 วัน |
| `lnwcost_accounts` | รายการบัญชีที่จำไว้ (sub, อีเมล, ชื่อ, `refreshToken`) สูงสุด 8 | 30 วัน |
| `lnwcost_oauth_state` | state + PKCE verifier ระหว่าง redirect | 10 นาที |
| `lnwcost_legal` | แผนที่ `sub` → เวอร์ชันข้อกำหนดที่ยอมรับ | ~400 วัน |

ไม่เก็บรหัสผ่านในคุกกี้ — มีเฉพาะโทเคน OAuth จาก Google ตามสิทธิ์ที่ผู้ใช้อนุญาต

### 2. Postgres (เฉพาะเมื่อตั้ง `DATABASE_URL`)

สคีมา: `src/lib/db/users.ts`, `src/lib/db/sheet-trash.ts`, `src/lib/security/shared-rate-limit.ts`

| ตาราง / คอลัมน์ | วัตถุประสงค์ |
|-----------------|-------------|
| `users` | `google_sub`, `email`, `name`, `spreadsheet_id`, `terms_*`, `banned_at`, `session_epoch` — บัญชี ชีตเริ่มต้น ยอมรับข้อกำหนด ระงับ abuse ยกเลิกคุกกี้หลังออกจากระบบ |
| `activity` | `google_sub`, `email`, `kind`, `route`, `created_at` — เหตุการณ์ `login`, `ocr`, `blocked`, `terms_accept` |
| `sheet_trash` | `google_sub`, `spreadsheet_id`, `supplier_name`, `supplier_id`, `doc_ids`, `snapshot`, `drive_file_ids`, `deleted_at` — ถังขยะข้ามอุปกรณ์. `snapshot` คือแถวชีตที่ผู้ใช้ยกเลิก (มีรายการสินค้าและราคา) เก็บ 30 วัน (`SHEET_TRASH_RETENTION_DAYS`) แล้ว `purgeExpiredSheetTrash` ลบ |
| `rate_limits` | `bucket_key` (`extract:{google_sub}`), `window_start`, `count` — โควตา OCR ต่อบัญชี ไม่มีเนื้อหาเอกสาร |

ข้อมูลจัดซื้อที่ยังใช้งานอยู่ที่ชีตของผู้ใช้ (`docs/DATA_MODEL.md`) ฐานนี้ถือสำเนาเฉพาะแถวที่ผู้ใช้ยกเลิก ในช่วง 30 วันที่กู้คืนได้

### 3. Log แพลตฟอร์ม (เช่น Vercel)

| แหล่ง | เนื้อหา |
|-------|---------|
| `logDone` | รหัสคำขอ, path, HTTP status เท่านั้น |
| `recordActivity` | `kind`, `sub`, `route` (ไม่ใส่อีเมลในบรรทัด log) |
| `recordActivity` + DB | แถวในตาราง `activity` ยังมีอีเมลเพื่อผู้ดูแลระบบ |

### 4. เบราว์เซอร์ของผู้ใช้ (ไม่อยู่บนเซิร์ฟเวอร์แอป)

| ที่เก็บ | ไฟล์อ้างอิง | หมายเหตุ |
|---------|-------------|----------|
| IndexedDB `lnwcost` | `src/lib/offline/db.ts` | คิวเอกสารและถังขยะชีต; บริษัท เมตาเอกสารออก และแคชตัวอย่างรุ่นเก่าคงอยู่แต่ไม่อ่าน และถูกล้างเมื่อออกจากระบบ |
| IndexedDB `lnwcost-companies:<Google sub>` | `src/lib/companies/account-db.ts` | บริษัท เมตาเอกสารออก และแคชตัวอย่างรูปแบบแยกตามบัญชี |
| IndexedDB `lnwcost-device-save` | `src/lib/po/device-save-folder.ts` | handle โฟลเดอร์บันทึกเอกสารออกลงเครื่อง |
| `localStorage` | `src/components/app-state.tsx`, `src/lib/cookie-consent/`, `src/lib/linked-sheets.ts` และคีย์ `lnwcost:*` อื่นใน client | consent, ชีตที่เชื่อม/ชีตหลัก, preference คุกกี้, แคชตัวอย่างรูปแบบ, โฟลเดอร์เอกสารออก, ร่างค่าใช้จ่ายโปรเจกต์ ฯลฯ |
| `sessionStorage` | `src/lib/home-import-session.ts`, `src/components/quick-price-compare-session.tsx`, `src/lib/sheets/pull-companies.ts`, `src/lib/product-cart.ts` (`lnwcost:product-cart-launch` ชั่วคราวเมื่อเปิดเอกสารจากตระกร้า) | คิวนำเข้าบนแท็บ, เปรียบราคา, ธง reconcile บริษัท, ตระกร้าสินค้าต่อบัญชี (ราคา/ชื่ออ้างอิงจากชีตที่โหลดแล้ว) |

### 5. ผู้ให้บริการภายนอก (ตามการกระทำของผู้ใช้)

- **Google** — Sheet, Drive, OAuth (นโยบาย Google). ดาวน์โหลดชีตเป็น `.xlsx` ผ่าน Drive export (`GET /api/sheets/export-xlsx`) สตรีมผ่านเซิร์ฟเวอร์แอปแล้วส่งให้เบราว์เซอร์ ไม่เก็บไฟล์บนดิสก์เซิร์ฟเวอร์
- **Vercel** — โฮสต์
- **OCR/AI** — Google Vision / extract ตามความยินยอม AI; **รูปผ่าน `/api/ocr/paddle` และ PDF สแกนผ่าน `/api/convert/document` อาจอ่านด้วย PaddleOCR บนเซิร์ฟเวอร์ (ในเครื่อง) แม้ปิดสวิตช์** — ไม่ส่งไป Google ในขั้นนั้น (`docs/OCR.md`)
- **เครื่องที่รันแอป (localhost)** — `/api/device/*` อ่านพาธและเขียน PDF/PNG ลงโฟลเดอร์ที่ผู้ใช้เลือก; บนโฮสต์ที่ไม่ใช่ loopback เส้นทางเหล่านี้ไม่ทำงาน

## API ที่เปิดเผยข้อมูลบัญชี

| Route | ใครเรียกได้ | คืนอะไร |
|-------|-------------|---------|
| `GET /api/auth/session` | เซสชันปัจจุบัน | `sub`, `email`, `name`, สถานะ legal |
| `GET /api/admin/abuse` | อีเมลใน `ADMIN_EMAILS` เท่านั้น | `activity` ล่าสุด (มีอีเมล) |

## ขั้นตอนตรวจสอบแบบสั้น (auditor)

1. อ่าน `src/lib/security/session.ts` — โครงสร้าง `SessionData` / คุกกี้
2. อ่าน `src/lib/db/users.ts` — ตารางและ `recordActivity`
3. อ่าน `src/lib/security/guard.ts` — รูปแบบ log คำขอ
4. ค้น `writeFile` / `fs.` / `writeFileSync` ใน `src/app/api/` และ `src/lib/po/local-device-folder.ts` — OCR ชั่วคราว และบันทึกเอกสารออกลงเครื่องเมื่อ loopback
5. เปรียบเทียบกับ `src/components/legal/privacy-prose.tsx` และ UI แถบคุกกี้ (`src/components/cookie-consent-host.tsx`)

## ความเสี่ยงที่ยังต้องรับทราบ (ไม่ใช่ “เก็บสุ่มเสี่ยง” แต่เป็นข้อมูลจำเป็น)

- โทเคน Google ในคุกกี้เข้ารหัส — จำเป็นต่อซิงก์ชีต; ปกป้องด้วย `SESSION_SECRET`, HttpOnly, HTTPS บน production
- คิว/ไฟล์บนอุปกรณ์ผู้ใช้ — ผู้ใช้ควบคุมผ่านเบราว์เซอร์หรือออกจากระบบพร้อมยืนยัน
- บันทึก PDF/PNG ลงโฟลเดอร์เครื่อง — เกิดเมื่อเปิดแอปที่ localhost และผู้ใช้เลือกโฟลเดอร์
- เมื่อเปิด DB — อีเมลใน `activity` สำหรับการสืบ abuse; จำกัดการอ่านด้วย `ADMIN_EMAILS`
