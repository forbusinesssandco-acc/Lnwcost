---
version: 1
slug: "src-app-settings-page-tsx"
primary_target: "src/app/settings/page.tsx"
related_targets: []
---

# Surface: Settings (`/settings`)

<!-- impeccable:surface-brief 1 -->

## Mode

Operate

## Visitor job

Connect Google, toggle features, read legal links.

## Success

Account state obvious; forms use `Field` + `TextInput`; destructive actions separated.

## Layout strategy

Operate bento: `PageHeader` + sheet workspace tile + `CompanySettings` (`bare`: `SectionHead` บริษัท, list, overlay form with ข้อมูลบริษัท / ติดต่อ / รูปบนเอกสาร — no section hints, footer in scroll). Messages as plain glass chip. Legal/support footer: inline on desktop; stacked at bottom on mobile.

## Components

`SettingsScreen`, `CompanySettings`, `Field`, `TextInput`, `GlassTextLink`, `Button`, `SectionHead`.
