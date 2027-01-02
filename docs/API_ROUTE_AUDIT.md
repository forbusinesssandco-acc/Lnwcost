# API route audit (auth, ข้อมูล, production)

ตาราง route ตรวจกับโค้ดเมื่อ 23 ธ.ค. 2569 — ครอบทุกไฟล์ใต้ `src/app/api/**/route.ts`. ส่วน Production env และโปรบ live เป็นผลตรวจครั้งก่อน ให้รันคำสั่งท้ายส่วนนั้นซ้ำก่อนอ้าง

อ้างอิงควบคุม: `src/lib/security/guard.ts` (rate limit + same-origin บน mutate), `src/lib/security/session.ts`, `src/lib/security/require-legal.ts`

## สัญลักษณ์

| คอลัมน์ | ความหมาย |
|---------|-----------|
| **Session** | `requireSession()` หรือพฤติกรรมเทียบเท่า |
| **Legal** | `legalAcceptanceBlocked` → 403 `legal_required` |
| **Limit** | `standard` 60/min · `extract` 8/min · `auth` 20/min ต่อ IP. Route OCR ทั้งสามมีโควตาเพิ่ม 8/min ต่อบัญชี (`extractQuotaBlocked`) เมื่อมี DB |
| **Persist เซิร์ฟเวอร์** | สิ่งที่อาจค้างหลังคำขอ (ไม่รวม Google Sheet ของผู้ใช้) |
| **Activity** | `recordActivity` → log + แถว `activity` เมื่อมี DB |

## Auth

| Route | Method | Session | Legal | Limit | Persist เซิร์ฟเวอร์ | Activity |
|-------|--------|---------|-------|-------|---------------------|----------|
| `/api/auth/google` | GET | — | — | auth | redirect OAuth เท่านั้น | — |
| `/api/auth/callback` | GET | สร้างเซสชัน | — | auth | คุกกี้เซสชัน; `users` upsert ถ้ามี DB | login / blocked |
| `/api/auth/session` | GET | อ่านเซสชัน | — | standard | ไม่เขียน | — |
| `/api/auth/switch` | POST | จาก `lnwcost_accounts` | — | auth | คุกกี้เซสชันใหม่ | login / blocked |
| `/api/auth/logout` | POST | อ่านแล้วลบ | — | auth | ลบคุกกี้/บัญชีในรายการ | — |

## User / legal / admin

| Route | Method | Session | Legal | Limit | Persist เซิร์ฟเวอร์ | Activity |
|-------|--------|---------|-------|-------|---------------------|----------|
| `/api/user/terms` | GET | ใช่ | — | standard | อ่าน cookie/DB | — |
| `/api/user/terms` | POST | ใช่ | — | standard | `lnwcost_legal` + `users.terms_*` | terms_accept |
| `/api/user/spreadsheet` | PUT | ใช่ | **ใช่** | standard | `users.spreadsheet_id` | — |
| `/api/admin/abuse` | GET, POST | ใช่ + `ADMIN_EMAILS` | **ใช่** | standard | อ่าน/อัปเดต `users.banned_at` | — |

## นำเข้า / แปลง / OCR (รับไฟล์หรือ base64)

| Route | Method | Session | Legal | Limit | Persist เซิร์ฟเวอร์ | Activity |
|-------|--------|---------|-------|-------|---------------------|----------|
| `/api/import/full` | POST | ใช่ | **ใช่** | standard | ชีต Google เท่านั้น | — |
| `/api/import/preview` | POST | ใช่ | **ใช่** | standard | ในหน่วยความจำ | — |
| `/api/import/dest-tabs` | POST | ใช่ | **ใช่** | standard | อ่านแท็บชีตปลายทาง | — |
| `/api/import/suppliers-append` | POST | ใช่ | **ใช่** | standard | เพิ่มแถวซัพพลายเออร์ในชีตผู้ใช้ แล้วซิงก์ชีตหลัก | — |
| `/api/convert/document` | POST | ใช่ | **ใช่** | standard | ในหน่วยความจำ; Firecrawl ถ้ามี key; PDF สแกนอาจเรียก Paddle หน้า 1 (tmp แล้วลบ, ไม่ขึ้นกับ consent OCR) + Vision เมื่อ `consent.ocr` | — |
| `/api/extract` | POST | ใช่ | **ใช่** | extract | ในหน่วยความจำ (+ AI ถ้าตั้งค่า) | ocr |
| `/api/ocr/vision` | POST | ใช่ | **ใช่** | extract | ส่ง Google Vision; ไม่เขียนดิสก์ | ocr |
| `/api/ocr/paddle` | POST | ใช่ | **ใช่** | extract | tmp แล้ว `rm` ใน `finally` | ocr |

**หมายเหตุ Legal:** ใช้ `requireSessionForApp` ทุก route ที่ต้อง session — **ยกเว้น** `/api/auth/session` และ `/api/user/terms`

## Google Sheet (`/api/sheets/*`)

ทุก route: **Session ใช่**, **Legal ใช่** (`requireSessionForApp`), **Limit** ตาม method (GET = standard, POST/PATCH/DELETE = standard + same-origin)

| Route | Methods | บทบาท | Persist เซิร์ฟเวอร์ |
|-------|---------|--------|---------------------|
| `catalog` | GET | อ่านแคตตาล็อกชีต | — |
| `connect` | POST | heal + เชื่อมชีต | `spreadsheet_id` ใน DB |
| `create` | POST | สร้างสเปรดชีต | DB ถ้าเชื่อม |
| `sync` | POST | ซิงก์คิวลงชีต | — |
| `schema` | POST | ตรวจ/ heal schema | — |
| `repair` | POST | ซ่อมแท็บซ้ำ | — |
| `reconcile-mark` | GET, POST | อ่าน/เขียน `appProperties.lnwcostReconcile` บนชีตหลัก | Drive appProperties |
| `reorder-columns`, `migrate-thai-addresses`, `migrate-identifier-digits`, `remove-thai-label-rows` | POST | ซ่อมเวิร์กบุ๊กเก่าจาก reconcile บริษัท | — |
| `goods-watch` | GET, POST, PATCH, DELETE | แท็บ `goods_watch` `work_checklist` `work_events` `work_statuses` | — |
| `rename` | POST | เปลี่ยนชื่อแท็บ | — |
| `companies` | GET, POST | อ่าน/เขียนแท็บ companies | — |
| `suppliers` | POST | เขียน suppliers | — |
| `captured` | GET | อ่านเอกสารจับ | — |
| `products` | GET | อ่าน `price_history` + `line_items` สรุปรายการสินค้า | — |
| `history` | GET | อ่าน `quotes_and_bills` + `suppliers` (`readHistoryTables`); query `view=owner` \| `ids` สำหรับชื่อชีต / รายการ `doc_id` — ไม่ใช่แท็บ `price_history` | — |
| `files`, `file` | GET, DELETE | ไฟล์ในแท็บ documents | — |
| `issued-doc` | GET, POST | อ่านรายละเอียด / push เอกสารออกเองหนึ่งฉบับ | — |
| `issued-docs` | GET, DELETE | รายการ / ยกเลิกเอกสารออกเอง | Postgres trash ถ้ามี DB |
| `kind-spreadsheet-picks` | GET | ชีตที่เลือกเป็นชีตชนิดเอกสารได้ (อ่านหัวคอลัมน์) | — |
| `stamp-kind-marks` | POST | ติด/ heal `lnwcostSheetKind` บน Drive | — |
| `purchase` | GET, POST, DELETE | purchases | — |
| `projects`, `projects/item`, `projects/expense` | CRUD | แท็บโปรเจกต์ | — |
| `export-xlsx` | GET | ดาวน์โหลดชีตเป็น `.xlsx` ผ่าน Drive export | สตรีมในหน่วยความจำ ไม่เขียนดิสก์เซิร์ฟเวอร์ |
| `trash`, `restore`, `delete` | GET, DELETE, POST | ถังขยะ (DB หรือ client) | Postgres trash ถ้ามี DB |

ข้อมูลจัดซื้อไปที่ **Google Sheet** ด้วย OAuth token ของผู้ใช้ — ไม่มีตาราง line items บนเซิร์ฟเวอร์

## Google Drive (`/api/drive/*`)

| Route | Methods | Session | Legal | Persist |
|-------|---------|---------|-------|---------|
| `download` | GET | ใช่ | **ใช่** | proxy จาก Drive |
| `upload` | POST | ใช่ | **ใช่** | อัปโหลด Drive |
| `folder` | GET, POST, DELETE | ใช่ | **ใช่** | โฟลเดอร์ Drive |
| `file` | POST | ใช่ | **ใช่** | ย้าย/ถังขยะไฟล์ |
| `copy` | POST | ใช่ | **ใช่** | คัดลอกไฟล์ |
| `supplier-quote-attachment` | POST | ใช่ | **ใช่** | แนบไฟล์ quote ซัพพลายเออร์ใน Drive |

## บันทึกลงเครื่อง (`/api/device/*`)

ทุก route: **Session ใช่**, **Legal ใช่**, **Limit** standard. `guardRequest(..., mutate: false)` แม้บางเส้นเป็น POST — ไม่บังคับ same-origin. โฮสต์ต้องเป็น loopback (`isLoopbackHost`); บน production ได้ 403 หรือ `path: null`.

| Route | Methods | บทบาท | Persist |
|-------|---------|--------|---------|
| `pick-folder` | POST | เปิดหน้าต่างเลือกโฟลเดอร์ Windows | พาธในเครื่องผู้ใช้ |
| `save-pdf` | POST | เขียน PDF/PNG ลงโฟลเดอร์ที่เลือก (`writePdfToLocalFolder`) | ไฟล์บนดิสก์เครื่องที่รันเซิร์ฟเวอร์ (loopback) |
| `folder-path` | GET | หาพาธโฟลเดอร์ตามชื่อ | — |
| `download-dir` | GET | พาธโฟลเดอร์ดาวน์โหลดของเบราว์เซอร์ | — |

## Production env (Vercel `forbusinesssandco/lnwcost`)

ตรวจด้วย `vercel env ls` + `GET /api/auth/session` บน deployment

| ตัวแปร | Production | หมายเหตุ |
|--------|------------|----------|
| `DATABASE_URL` + ชุด Neon | ตั้งครบ Production/Preview/Dev | `dbConfigured: true` บน live |
| `GOOGLE_CLIENT_ID` / `SECRET` | ตั้ง (รายการ Vercel แสดง Encrypted) | live: `configured: true` |
| `SESSION_SECRET` | ตั้ง | ปิดผนึกคุกกี้ |
| `GOOGLE_VISION_API_KEY` | ตั้ง | live: `visionConfigured: true` |
| `NEXT_PUBLIC_APP_URL` | `https://lnwcost.vercel.app` | ไม่ตรง `.env.example` (`lnwcost.com`) |
| `ADMIN_EMAILS` | **ไม่พบในรายการ env** | `/api/admin/abuse` จะ 404 สำหรับทุกคนจนกว่าจะเพิ่ม |
| `BANNED_GOOGLE_SUBS` | ไม่ตั้ง | ใช้ได้เฉพาะ ban ใน DB |
| `FIRECRAWL_*`, `AI_*` | ไม่ตั้ง | แปลงเอกสาร/AI ใช้เส้นทางไม่มี vendor เหล่านี้ |

**โปรบ live:**

- `https://lnwcost.vercel.app/api/auth/session` → 200, `configured` / `visionConfigured` / `dbConfigured` = true
- `https://lnwcost.com` → **500 / DNS ยังไม่ชี้ Vercel** — ดู [`WEB_DOMAIN.md`](WEB_DOMAIN.md)

**การตรวจซ้ำ (ผู้ตรวจภายนอก):**

```bash
npx vercel env ls production   # ใน repo ที่ลิงก์โปรเจกต์แล้ว
curl -sS https://lnwcost.vercel.app/api/auth/session
```

อย่า commit ไฟล์จาก `vercel env pull` — ถูกกันด้วย `.env*` ใน `.gitignore`

## Smoke test

```bash
node scripts/api-route-smoke.mjs http://localhost:3000
node scripts/api-route-smoke.mjs https://lnwcost.vercel.app

# คัดลอกค่า lnwcost_session จาก DevTools → Cookies
set LNWCOST_SESSION_COOKIE=lnwcost_session=...
node scripts/api-route-smoke.mjs http://localhost:3000
```

Session จริง (local): หลัง OAuth + ยอมรับข้อกำหนด — ไม่มี 5xx; OCR/paddle คืน 400 เมื่อ body ว่าง (ไม่ใช่ 403)

## สรุปความเสี่ยงที่ไม่ใช่ “เก็บสุ่มเสี่ยง”

- ไม่มี route สาธารณะรับรหัสผ่านหรือบัตร
- Mutate ทุกเส้นทางผ่าน `guardRequest(..., mutate: true)` ต้อง same-origin
- Log มาตรฐานไม่มีเนื้อหาเอกสาร
- **Legal gate ที่ API:** ครบผ่าน `requireSessionForApp` ใน `src/lib/security/require-legal.ts`