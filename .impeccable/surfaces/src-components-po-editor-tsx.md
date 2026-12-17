---
version: 1
slug: "src-components-po-editor-tsx"
primary_target: "src/components/po-editor.tsx"
related_targets: []
---

# Surface: PO / Quote editor (overlay)

<!-- impeccable:surface-brief 1 -->

## Mode

Operate

## Visitor job

Fill document meta, party, and line items; preview PDF; download, save to Drive, or place purchase order (from quote).

## Success

Three scroll regions on desktop; stacked sections with dividers on mobile; actions separated from dismiss.

## Layout strategy

`PageHeader` (title only) + status chip in dialog header. Single scroll body; three columns: **ข้อมูลเอกสาร** (includes หมายเหตุ) · **คู่ค้า** (shared neutral labels) · **รายการสินค้า** — `SectionHead` without hints. Compact action footer inside scroll. `PoForm` ใน `po-editor.tsx` ใช้ทุกชนิดเอกสารออก จุด mount คือ `SalesDocEditor` ใน `po-editor-entry.tsx`.

## Components

`PoForm`, `PoLineEditorRow`, `SectionHead`, `PageHeader`, `Field`, `SheetSuggest`, `DismissibleOverlay`.

## Constraints

Sarabun 400; glass chips; no gradient text. Line editor density unchanged. Confirm before line delete.