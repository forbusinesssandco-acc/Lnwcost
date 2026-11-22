---
version: 1
slug: "src-app-page-tsx"
primary_target: "src/app/page.tsx"
related_targets: []
---

# Surface: Home (`/`)

<!-- impeccable:surface-brief 1 -->

## Mode

Operate

## Visitor job

Complete capture → review → sync → compare on `/` without leaving the page.

## Success

User can upload or create a quote, edit inline, sync to sheet, and see compare preview; sheet onboarding visible when disconnected.

## Layout strategy

`PageHeader` + status chips + steps rail (flat rows, no nested glass cards) + embedded `PriceTicket`. CTA block is a plain grid, not a stacked card shell.

## Components (incumbent)

`HomeScreen`, `ActionTile`, `PrimaryCtaLink`, `StatusChip`, `Card`.

## Voice

Thai, concise, no marketing hype.

## Constraints

Preserve glassmorphism CTAs (`glass-btn*`); no solid emerald fills. JSON-LD stays in `page.tsx` only.
