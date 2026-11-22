---
name: Lnwcost
description: Pastel glass procurement PWA for Thai unit-price comparison
colors:
  canvas: "#ebf1f8"
  ink: "#3f4d5e"
  emerald: "#4a9382"
  emerald-ink: "#2d6b5b"
  amber: "#c9915e"
  amber-ink: "#8f5c32"
  muted: "#7a8798"
  line: "rgba(146, 165, 190, 0.34)"
  pastel-mint: "#cceee4"
  pastel-mint-soft: "#e3f6f0"
  pastel-peach: "#fde5d6"
  pastel-lilac: "#e3e8f9"
  glass-bg: "rgba(255, 255, 255, 0.52)"
  glass-bg-strong: "rgba(255, 255, 255, 0.68)"
  glass-edge: "rgba(155, 175, 205, 0.22)"
  destructive: "#d48484"
  reduced-transparency-fallback: "#f8fafc"
typography:
  body:
    fontFamily: "var(--font-sarabun), sans-serif"
    fontWeight: 400
    lineHeight: 1.5
    fontSize: "1rem"
  display:
    fontFamily: "var(--font-sarabun), sans-serif"
    fontWeight: 400
    fontSize: "clamp(1.75rem, 4vw, 2.125rem)"
    lineHeight: 1.2
  label:
    fontFamily: "var(--font-sarabun), sans-serif"
    fontWeight: 400
    fontSize: "0.875rem"
    lineHeight: 1.4
  nav-mobile:
    fontFamily: "var(--font-sarabun), sans-serif"
    fontWeight: 400
    fontSize: "0.75rem"
  caption:
    fontFamily: "var(--font-inter), sans-serif"
    fontWeight: 400
    fontSize: "0.625rem"
  article:
    fontFamily: "var(--font-sarabun), sans-serif"
    fontWeight: 400
    fontSize: "1.02rem"
    lineHeight: 1.75
  price-compact:
    fontFamily: "var(--font-inter), sans-serif"
    fontWeight: 400
    fontSize: "1.35rem"
  price-display:
    fontFamily: "var(--font-inter), sans-serif"
    fontWeight: 400
    fontSize: "1.85rem"
  numeric:
    fontFamily: "var(--font-inter), sans-serif"
    fontWeight: 400
    fontFeature: '"tnum" 1'
rounded:
  sm: "8px"
  nav: "16px"
  control: "20px"
  card: "24px"
  chrome: "28px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  touch-min: "44px"
components:
  button-primary:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "12px 16px"
    height: "48px"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "12px 16px"
    height: "48px"
  input-field:
    backgroundColor: "rgba(255, 255, 255, 0.45)"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "12px"
    height: "48px"
  card-container:
    backgroundColor: "{colors.glass-bg-strong}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "16px"
---

# Design System: Lnwcost

## Overview

**Creative North Star: "The Glass Ledger"**

Lnwcost is an **Operate-mode** productivity PWA: buyers scan numbers, compare unit prices, and move documents through a queue. The interface reads like organized paperwork seen through frosted glass—calm pastel atmosphere, legible Thai copy, and tactile liquid controls that communicate depth without painting buttons in brand green.

The page canvas is never flat white. Three large radial pastels (`--pastel-lilac`, `--pastel-peach`, `--pastel-mint-soft`) sit on `--canvas`, while chrome (nav, header, cards) uses translucent white stacks with hairline borders and inner highlights. Status is communicated with **colored dots and ticket ticks**, not filled CTA blocks.

**Key characteristics:**

- Weight **400 everywhere** in UI (Sarabun body, Inter tabular numbers).
- **Liquid glass buttons** (`interactive-liquid*`) instead of solid primary fills.
- **Lucide** icons via `LucideGlyph` / `NavRouteIcon`; no emoji or trademark Simple Icons.
- **Mobile-first shell**: bottom `glass-pill` nav (shrinks on scroll), fixed desktop sidebar (`w-60`, `rounded-[28px]`).
- Canonical CSS: `src/app/globals.css` + `design-system/lnwcost/tokens.css` (older `tokens.json` may lag—trust shipped CSS).

Authoritative companions: `PRODUCT.md`, `design-system/lnwcost/MASTER.md`, `.cursor/rules/ui-ux-pro-max.mdc`.

## Colors

Cool paper canvas with sage **emerald** accents and warm **amber** warnings; ink-like text on glass, never pure black.

### Primary

- **Sage Signal** (`#4a9382` / `var(--emerald)`): focus rings, online dots, “best price” status dots. Used sparingly as ink on dots—not as button background.
- **Deep Ledger** (`#2d6b5b` / `var(--emerald-ink)`): selection text color, emphasis on mint highlights.

### Secondary

- **Warm Ticket** (`#c9915e` / `var(--amber)`): offline/warn dots, “ราคาขึ้น” emphasis in tickets.
- **Amber Note** (`#8f5c32` / `var(--amber-ink)`): supporting warm ink when needed.

### Neutral

- **Cool Canvas** (`#ebf1f8` / `var(--canvas)`): body background base beneath pastel radials.
- **Ink Body** (`#3f4d5e` / `var(--ink)`): default text on glass surfaces.
- **Quiet Label** (`#7a8798` / `var(--muted)`): eyebrows, helper lines, secondary metadata.
- **Hairline** (`rgba(146, 165, 190, 0.34)` / `var(--line)`): borders, ticket perforation dots.
- **Frost Stack** (`rgba(255,255,255,0.52–0.68)`): `glass-bg`, `glass-bg-strong` for cards/chrome.
- **Pastel Atmosphere** (`#e3e8f9`, `#fde5d6`, `#e3f6f0`): ambient page gradients only—not button fills.

### Named Rules

**The No Fill Button Rule.** Primary actions never use `bg-emerald` or solid accent fills. Elevation and white glass gradients carry affordance (`interactive-liquid-raised` vs `interactive-liquid-quiet`).

**The Dot-Not-Badge Rule.** State colors appear as `status-dot`, queue badges, or ticket ticks—not full-width colored banners.

## Typography

**Body font:** Sarabun (`--font-sarabun`, weight 400 only, Thai + Latin subsets loaded in `src/app/layout.tsx`).

**Numeric font:** Inter (`--font-inter`, weight 400, `font-variant-numeric: tabular-nums`, class `.num`).

**Character:** Friendly procurement desk—never “startup bold”. Headings use the same weight as body; hierarchy comes from size and color, not weight.

### Hierarchy

- **Display** (400, `text-[1.75rem]` → `md:text-[2.125rem]`, leading tight): page titles (`PageHeader` `h1`).
- **Title** (400, `text-lg`): section titles, empty states.
- **Body** (400, `text-base`, relaxed leading): primary copy; cap width ~`max-w-lg` for leads.
- **Label** (400, `text-sm` / `text-xs`, `text-muted`): eyebrows, field labels, ticket captions.
- **Numeric display** (400, Inter, `text-[1.35rem]`–`1.85rem`, leading none): unit prices in `PriceTicket`.

### Named Rules

**The Single Weight Rule.** Global guard in `globals.css` forces 400 on `h1–h6`, `button`, `label`, `.num`. Do not add `font-medium`, `font-semibold`, or `font-bold` to UI.

**The Thai-First Rule.** `lang="th"` on `<html>`; body copy in Sarabun. Inter is for numbers and queue counts only.

## Layout

**Spatial model:** centered main column `max-w-3xl`, with desktop offset for fixed sidebar (`md:pl-[18.5rem]`). Content padding `px-4 pt-4 pb-36` mobile, `md:pt-24 md:pb-28` desktop (room for chrome).

**Chrome:**

- Desktop: fixed glass sidebar `w-60`, top header bar `h-14`, both `rounded-[22px]`–`28px`.
- Mobile: `MobileBar` + bottom `glass-pill` nav with safe-area inset; pill shrinks to icon-only after `scrollY > 12`.

**Density:** card padding `p-4`; controls `min-h-12` (48px) with `--touch-min: 44px` on nav icons. Main routes use full-width tiles on small screens.

**Motion entry:** `.page-enter` 400ms ease fade/slide on route content; respect `prefers-reduced-motion` (globals hard-resets durations).

## Elevation & Depth

Hybrid **tonal glass + directional shadow**. Depth is conveyed by stacked translucent whites, inset hairlines, and blue-gray drop shadows—not Material gray elevation steps.

Flat-at-rest surfaces use `.glass` / `.glass-card`. Interactive targets add `interactive-liquid` multi-layer shadow stacks. Hover (pointer devices) lifts `translateY(-2px) scale(1.01)` on liquid controls.

### Shadow Vocabulary

- **Glass hairline** (`inset 0 1px 0 var(--glass-hairline)`): default glass rim light.
- **Liquid raised** (`0 14px 36px rgba(58, 82, 120, 0.16)` + insets): primary CTAs (`interactive-liquid-raised`).
- **Liquid quiet** (`0 6px 18px rgba(58, 82, 120, 0.1)`): secondary tiles and ghost actions.
- **Ticket best** (`0 12px 28px rgba(58, 82, 120, 0.14)`): winning price card emphasis.

### Named Rules

**The Glass Not Gray Rule.** Avoid nested gray cards on colored backgrounds. One glass layer per grouping; use spacing to separate, not another card shell.

**The Reduced Transparency Fallback Rule.** `@media (prefers-reduced-transparency: reduce)` swaps glass to opaque `#f8fafc` with simple borders—never leave unreadable blur.

## Shapes

Soft **superellipse corners**: controls at `rounded-[1.25rem]` (20px), cards at `rounded-3xl` (24px), hero/sidebar at 28px, chips/pills at `rounded-full`.

Borders are light white or `glass-edge`, often 1–1.5px. `PriceTicket` uses a perforated dot strip (`radial-gradient` tick marks)—signature “receipt” silhouette.

Nav items: `border-radius: 16px` inactive; active `nav-item-active` restores liquid glass fill.

## Components

### Buttons

- **Shape:** `rounded-[1.25rem]` (20px), `min-h-12`, `px-4`, class `spring` + `touch-manipulation`.
- **Primary / danger:** `interactive-liquid interactive-liquid-raised` (no fill color).
- **Quiet:** `interactive-liquid interactive-liquid-quiet`.
- **Focus:** `focus-visible:outline-2 outline-offset-2 outline-emerald` (`focusRing` export).
- **Disabled:** `opacity-45`, no transform.
- **Active:** scale `0.97`, inset shadow (`.interactive-liquid:active`).

### Inputs

- **TextInput:** `glass-chip min-h-12 rounded-2xl px-3 text-base`; focus uses emerald outline plus a light emerald ring (see `TextInput` in `src/components/ui.tsx`).
- **Field label:** `text-sm text-ink`, `mb-1.5`.

### Cards / Containers

- **Card:** `glass-card rounded-3xl p-4`.
- **Hero panel:** `.hero-panel` gradient into pastel lilac at bottom edge.
- **Empty state:** centered `Card` + `glass-chip` icon well `size-14 rounded-2xl`.

### Chips / Status

- **StatusChip:** `status-chip-{ok|warn|neutral}` + tonal dot (`bg-emerald` / `bg-amber` / `bg-muted`), `rounded-full`, `min-h-8`, glass background.
- **Queue badge:** `glass-chip` pill on nav icon, `text-[10px]`, Inter nums.

### Navigation

- **Desktop sidebar links:** `nav-item` + `interactive-liquid-subtle`; active adds `nav-item-active`.
- **Mobile pill:** `.glass-pill` fixed bottom center; `.glass-pill-shrunk` hides labels.
- **Skip link:** `sr-only` → visible on focus with white bg.

### Links / Tiles

- **ActionTile / GlassTextLink / PrimaryCtaLink:** liquid quiet or raised variants, chevron `ChevronEnd`, icon ring on primary CTA (`liquid-icon-ring size-10 rounded-xl`).

### PriceTicket (signature)

- Glass card with left perforated strip, muted caption, large `.num` price, unit suffix formatted as บาท per unit (see `PriceTicket` in `src/components/price-ticket.tsx`).
- Tones: `ticket-best` (best price), `ticket-elevated-warn` (price up), default plain glass.

## Do's and Don'ts

### Do:

- **Do** import tokens via `globals.css` (`@import design-system/lnwcost/tokens.css`) and extend in `:root` for app-specific aliases (`--canvas`, `--ink`, glass stack).
- **Do** reuse primitives from `src/components/ui.tsx` before one-off styling.
- **Do** run `npm run impeccable:detect` and scan `http://localhost:3000` after visual changes.
- **Do** honor `prefers-reduced-motion` and `prefers-reduced-transparency` behaviors already in `globals.css`.

### Don't:

- **Don't** ship purple-to-blue marketing gradients, gradient text, or glow shadows on Operate screens.
- **Don't** use bounce/elastic easing on new surfaces (`cubic-bezier(0.34, 1.25, 0.64, 1)` exists on legacy `.spring`—avoid extending it).
- **Don't** add `font-medium`/`bold` for hierarchy; use size and `text-muted` instead.
- **Don't** treat `design-system/lnwcost/tokens.json` as runtime truth when it conflicts with `globals.css` / `tokens.css`.
- **Don't** use emoji or unapproved Simple Icons as UI decoration.