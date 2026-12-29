# เอกสารสำหรับ agent / skill เสริม

ดัชนีหลักของโปรเจ็กต์ยังอยู่ [`docs/README.md`](../README.md) และ [`AGENTS.md`](../../AGENTS.md) — โฟลเดอร์นี้เป็น playbook เฉพาะงาน (issues, triage, อภิธาน)

| ไฟล์ | ใช้เมื่อ |
|------|---------|
| [`domain.md`](domain.md) | วิธีใช้ **`CONTEXT.md`** ก่อน explore (ไม่ใช่ DNS — ดู [`WEB_DOMAIN.md`](../WEB_DOMAIN.md)); ดู [`ARCHITECTURE.md`](../ARCHITECTURE.md) § จุดที่ agent มักอ่านผิด |
| [`sheet-read-performance.md`](sheet-read-performance.md) | แตะโหลดชีต / Drive / schema / ตามของ — ห้ามทำให้ช้าซ้ำ; คู่กับ `npm run check:sheet-read-seams` |
| [`issue-tracker.md`](issue-tracker.md) | สร้าง/อ่าน GitHub Issues ด้วย `gh` |
| [`triage-labels.md`](triage-labels.md) | ป้าย `needs-triage`, `ready-for-agent`, ฯลฯ |