# โดเมนเว็บ `lnwcost.com` (DNS / Vercel)

> **ไม่ใช่** [`docs/agents/domain.md`](agents/domain.md) — ไฟล์นั้นคือคู่มือให้ skill ใช้ **`CONTEXT.md`** (อภิธานโดเมนธุรกิจ) ไม่เกี่ยว DNS

## ทำได้จากที่นี่ vs ต้องทำที่คุณ

| ขั้น | Agent / Vercel CLI | คุณ (registrar / Google) |
|------|-------------------|---------------------------|
| ผูกโดเมนกับโปรเจกต์ `lnwcost` | ทำแล้ว (`lnwcost.com` ใน team `forbusinesssandco`) | — |
| **DNS** `A @ → 76.76.21.21` หรือ NS ไป Vercel | **ไม่ได้** (ไม่มีรหัส registrar) | **บังคับ** — จนกว่าจะทำ โดเมนจะยัง 500/ไม่ชี้ deployment |
| `NEXT_PUBLIC_APP_URL` = `https://lnwcost.com` | อัปเดต Production + Preview แล้ว | ตรวจหลัง DNS ว่า OAuth ใช้ origin ถูก |
| Deploy โค้ด (OCR legal gate) | `vercel deploy --prod --archive=tgz` | หรือ push Git ถ้าเชื่อม repo |
| Google OAuth redirect | **ไม่ได้** (ไม่มี Google Cloud Console API) | เพิ่ม URIs ด้านล่าง |

### Google Cloud Console → OAuth client (Web)

**Authorized JavaScript origins**

- `https://lnwcost.com`
- `https://lnwcost.vercel.app` (เก็บไว้ระหว่างเปลี่ยน DNS)

**Authorized redirect URIs**

- `https://lnwcost.com/api/auth/callback`
- `http://localhost:3000/api/auth/callback` (dev)
- `https://lnwcost.vercel.app/api/auth/callback` (สำรอง)

## สถานะ (ธ.ค. 2569)

| รายการ | ผล |
|--------|-----|
| Production ที่ใช้งานได้ | `https://lnwcost.vercel.app` |
| `lnwcost.com` บน Vercel | เพิ่มในโปรเจกต์ `lnwcost` แล้ว (`vercel domains add lnwcost.com`) |
| ยืนยันโดเมนบน Vercel | **ยังไม่สำเร็จ** — `403` ไม่มีสิทธิ์จัดการ DNS ของโดเมนใน team นี้ |
| DNS สาธารณะ (8.8.8.8) | `NXDOMAIN` — ยังไม่ชี้ Vercel หรือโดเมนหมดอายุ/ผิด registrar |

อาการ `https://lnwcost.com` คืน **500** มักมาจากโฮสต์อื่นที่ชี้ชั่วคราว ไม่ใช่ deployment `lnwcost.vercel.app` ที่ `GET /api/auth/session` คืน 200

## แก้ให้โดเมนหลักทำงาน

1. ที่ **registrar** ของ `lnwcost.com` — ตรวจว่าโดเมนยัง active และคุณเข้าถึง DNS ได้
2. ที่ **Vercel** → โปรเจกต์ `lnwcost` → Domains → Verify `lnwcost.com` (TXT หรือตามที่ Vercel แสดง)
3. ตั้ง DNS:
   - **A** `@` → `76.76.21.21` หรือ **CNAME** `@` / `www` → `cname.vercel-dns.com` (ตามคำแนะนำใน dashboard)
4. หลัง SSL ผ่าน — ตั้ง env Production:
   - `NEXT_PUBLIC_APP_URL=https://lnwcost.com`
   - อัปเดต **Authorized redirect URI** ใน Google Cloud Console ให้รวม `https://lnwcost.com/api/auth/callback`
5. Redeploy หรือรอ env ใหม่

จนกว่า DNS จะพร้อม ใช้ `NEXT_PUBLIC_APP_URL=https://lnwcost.vercel.app` และ OAuth redirect ตาม URL นี้