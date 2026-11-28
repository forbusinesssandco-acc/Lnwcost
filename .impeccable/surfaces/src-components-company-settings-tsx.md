---
version: 1
slug: "src-components-company-settings-tsx"
primary_target: "src/components/company-settings.tsx"
related_targets: ["src/app/settings/page.tsx"]
---

# Surface: Company settings (settings `/settings`)

<!-- impeccable:surface-brief 1 -->

## Mode

Operate

## Visitor job

Add or edit buyer companies used on PO/quote PDF headers.

## Success

List on settings bento tile; edit overlay matches PO editor patterns (header, sections, scroll body, inline footer).

## Layout strategy

**List tile:** `SectionHead` บริษัท · add row · company chips · status note.

**Edit overlay:** `PageHeader` (no hint) · chip ค่าเริ่มต้น · sections: ข้อมูลบริษัท · ติดต่อ · รูปบนเอกสาร · action footer inside scroll.

## Constraints

`ConfirmDialog` for delete logo/company. Sarabun 400; glass fields.