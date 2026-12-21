---
version: 1
slug: "src-app-documents-page-tsx"
primary_target: "src/app/documents/page.tsx"
related_targets:
  - "src/components/issued-documents-screen.tsx"
---

# Surface: Issued documents (`/documents`)

<!-- impeccable:surface-brief 1 -->

## Mode

Operate

## Visitor job

Find PDFs the team issued (PO, PQT, tax invoice, billing note, receipt), open Drive, cancel a mistaken issue into trash so it can be restored.

## Success

Rows show doc kind, number, counterparty, totals; destructive cancel uses `ConfirmDialog`; empty state when no sheet linked.

## Layout strategy

Operate bento: `PageHeader` + list tiles + `StatusNoticeBanner` on errors. Progress for long Drive/sheet ops via `OperationProgressDialog`.

## Components

`IssuedDocumentsScreen`, `ConfirmDialog`, `BentoTile`, `EmptyState`, `PrimaryCtaLink`, `GlassHintIconButton`.

## Data

`GET /api/sheets/issued-docs`; cancel via same route with `ConfirmDialog` → destructive handler only in `onConfirm`.