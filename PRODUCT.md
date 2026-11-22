# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, deployed as a PWA on Vercel. Fonts via `next/font` (Sarabun + Inter). Client data flows include Google Sheets sync and document capture (PDF/images).

## Users

Procurement and back-office staff in Thailand who need to compare **unit prices** across suppliers, invoices, and quotes. They work on desktop and mobile, often under time pressure during purchasing decisions.

## Product Purpose

Lnwcost helps teams capture price documents, normalize line items, and compare cost per unit so they can pick the best offer with confidence. Success means fewer manual spreadsheet errors, faster comparisons, and a trustworthy audit trail in their sheet.

## Positioning

B2B productivity PWA — not a generic marketplace. The product is the **comparison workflow** (capture → review → sync → compare), tuned for Thai VAT wording and local procurement habits.

## Constraints

- Thai-first UI copy and typography (Sarabun body; tabular numbers in Inter).
- Pastel glass visual language is intentional; do not revert to default “AI SaaS” purple gradients or purple-to-blue hero treatments.
- Buttons use TypeUI-style glassmorphism (translucent fill + backdrop blur), not solid filled brand-color buttons — see `src/app/globals.css` and `.cursor/rules/ui-ux-pro-max.mdc`.
- Lucide for UI icons; Simple Icons only from `SIMPLE_ICON_ALLOWLIST` (no trademark logos).
- Design tokens: `design-system/lnwcost/MASTER.md`, `tokens.css`, and shipped `src/app/globals.css`.
- Marketing / OG illustrations: **Stageshow** (`.agents/skills/stageshow`) with Lnwcost look `design-system/stageshow/lnwcost-look.css` — not a substitute for the live PWA UI.

## Accessibility

Target WCAG-minded defaults: minimum 44×44px touch targets, visible focus rings, `prefers-reduced-motion` respected. Primary language Thai.

## Voice

Professional, clear, concise Thai. Avoid marketing fluff on Operate surfaces; labels should match how buyers already talk about VAT and unit pricing.

## Open decisions

- Pilot tenant: `NEXT_PUBLIC_PILOT_*` (default example: 4 Engineering Solution). Full contract: `docs/SPEC.md`.
- Post-pilot paid feature list and payment provider (during pilot all features free per grill).
- AI vendor env (`AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`) when OCR/match AI is enabled in production.