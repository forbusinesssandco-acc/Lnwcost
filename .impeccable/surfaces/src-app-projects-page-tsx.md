---
version: 1
slug: "src-app-projects-page-tsx"
primary_target: "src/app/projects/page.tsx"
related_targets:
  - "src/app/projects/[title]/page.tsx"
  - "src/components/projects-screen.tsx"
  - "src/components/project-detail-screen.tsx"
  - "src/components/project-expense-grid.tsx"
  - "src/components/active-project-bar.tsx"
---

# Surface: Project (`/projects`, `/projects/[title]`)

<!-- impeccable:surface-brief 1 -->

## Mode

Operate

## Visitor job

เลือกแท็บงานในชีตสำหรับบันทึกบิล เปิดรายละเอียด แก้ตารางค่าใช้จ่าย สร้าง/ลบ Project

## Success

รายการสแกนได้ ชัดว่า Project ไหนใช้งานอยู่ รายละเอียดมีแถบเครื่องมือเดียว ตารางอยู่ในกรอบงานชัดเจน แถบบนหน้าหลักสอดคล้องกับรายการ

## Layout strategy

Operate แบบเอกสารที่สร้าง: หัว `PageHeader` คู่ปุ่มหลัก แบนเนอร์สถานะ Project ปัจจุบัน รายการเป็นแถวการ์ดพร้อมทางเข้า รายละเอียดมี back + บันทึก + ลบในแถบเดียว ตารางอยู่ใน `glass-card`

## Components

`ProjectsScreen`, `ProjectDetailScreen`, `ProjectExpenseGrid`, `ActiveProjectBar`, `AppDialogShell`, `ConfirmDialog`, `PageHeader`, `EmptyState`, `StatusNoticeBanner`

## Direction contract

THESIS: Project คือจัดการแท็บงานในชีต — ลำดับชั้นคือ «ปัจจุบัน → รายการ → ตาราง» ไม่ซ่อนการเลือกไว้ในรายละเอียดอย่างเดียว

OWN-WORLD: Pastel glass เดิม Sarabun 400 ปุ่ม glass-btn ไม่เติมสีทึบ

STORY: ผู้ใช้เห็นทันทีว่าบิลจะลงแท็บไหน เปิดงาน แก้ค่าใช้จ่าย บันทึกการเลือก

FIRST VIEWPORT: รายการ — หัว Project + สร้าง; แบนเนอร์ Project ปัจจุบัน; การ์ดรายชื่อ รายละเอียด — ย้อนกลับ ชื่องาน บันทึก ตารางในการ์ด

FORM: Extend incumbent list/detail pattern (issued documents, glass-card rows)

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance