---
name: Lnwcost
description: Pastel glass procurement PWA for Thai unit-price comparison
colors:
  canvas: "#ffffff"
  glass-shadow: "rgba(0, 48, 112, 0.08–0.14)"
  ink: "#16324a"
  muted-foreground: "#4a6074"
  emerald: "#0058a8"
  emerald-ink: "#003070"
  olive: "#1a6bb5"
  amber: "#f06800"
  amber-ink: "#9a3c00"
  ok: "#2f8f62"
  muted-foreground: "#5c6778"
  line: "rgba(146, 165, 190, 0.34)"
  pastel-mint: "#d5e6f5"
  pastel-mint-soft: "#e8f1f8"
  pastel-peach: "#fde6d4"
  pastel-lilac: "#d6e4f2"
  glass-fill: "rgba(255, 255, 255, 0.62)"
  glass-fill-strong: "rgba(255, 255, 255, 0.74)"
  glass-fill-subtle: "rgba(255, 255, 255, 0.48)"
  glass-edge: "rgba(255, 255, 255, 0.38)"
  glass-blur-light: "10px"
  glass-blur-medium: "18px"
  glass-blur-heavy: "28px"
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
    fontSize: "clamp(1.5rem, 4vw, 1.75rem)"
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
  dense:
    fontFamily: "var(--font-sarabun), sans-serif"
    fontWeight: 400
    fontSize: "0.6875rem"
  compact:
    fontFamily: "var(--font-sarabun), sans-serif"
    fontWeight: 400
    fontSize: "0.8125rem"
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
    backgroundColor: "rgba(255, 255, 255, 0.48)"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "12px"
    height: "48px"
  card-container:
    backgroundColor: "{colors.glass-fill-strong}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "16px"
---

# Design System: Lnwcost

## Overview

**Creative North Star: "Pastel Glassmorphism"**

Lnwcost is an **Operate-mode** productivity PWA: buyers scan numbers, compare unit prices, and move documents through a queue. The visual system follows **[TypeUI Glassmorphism](https://www.typeui.sh/design-skills/glassmorphism)** — layered translucent surfaces, `backdrop-filter` blur tiers, and edge-light borders — while keeping the **logo blue / orange** brand on a white canvas.

The page base is flat white (`#ffffff`), with no ambient color wash. Chrome (nav, header, cards) uses frosted glass at light / medium / heavy blur. Status is communicated with **colored dots and ticket ticks**, not filled CTA blocks.

**Key characteristics:**

- Weight **400 everywhere** in UI (Sarabun body, Inter tabular numbers).
- **Glass buttons** (`glass-btn*`) — **transparent at rest**, no border. Quick compare hover **scales icon/label only** (no lens frame). Not solid primary fills.
- **Lucide** icons via `LucideGlyph` / `NavRouteIcon`; no emoji or trademark Simple Icons.
- **Mobile-first shell**: bottom `glass-pill` nav (shrinks on scroll), fixed desktop sidebar (`w-60`, `rounded-[28px]`).
- Canonical CSS: `src/app/globals.css` + `design-system/lnwcost/tokens.css` (older `tokens.json` may lag—trust shipped CSS).

Authoritative companions: `PRODUCT.md`, `design-system/lnwcost/MASTER.md`, `.cursor/rules/ui-ux-pro-max.mdc`.

## Colors

White canvas with slate, olive, and amber brand marks; ink-like text on glass, never pure black. Match and error stay outside the brand trio (`--ok`, destructive).

### Primary

- **Slate** (`#5c7c99` / `var(--emerald)`): about 60% of brand color. Focus rings, online dots, signal dots. Ink on dots, not a button fill.
- **Slate Ink** (`#3e5870` / `var(--emerald-ink)`): selection text and emphasis on pale slate washes.

### Secondary

- **Olive** (`#73865a` / `var(--olive)`): about 30%. Supporting marks and chart series.
- **Amber** (`#c49a4a` / `var(--amber)`): about 10%. Offline dots and “ราคาขึ้น” emphasis.
- **Amber Ink** (`#7a6230` / `var(--amber-ink)`): warm ink on pale amber.
- **Match** (`#2f8f62` / `var(--ok)`): semantic “ตรงกัน” only. Not a brand color.

### Neutral

- **White Canvas** (`#ffffff` / `var(--canvas)`): body background beneath the light radials.
- **Ink Body** (`#3f4d5e` / `var(--ink)`): default text on glass surfaces.
- **Quiet Label** (`#5c6778` / `var(--color-muted-foreground)`): eyebrows, helper lines, secondary metadata (≥4.5:1 on light glass).
- **Hairline** (`rgba(146, 165, 190, 0.34)` / `var(--line)`): borders, ticket perforation dots.
- **Frost Stack** (`rgba(255,255,255,0.48–0.78)`): `--glass-fill* ` for cards/chrome/inputs — **not** button fills.
- **Liquid glass** (`--liquid-glass-*`): mobile `liquid-glass-pill` only — borderless blur + soft shadow; แท็บเลือกเปลี่ยนสีไอคอน ไม่ใช้ blob.
- **Pastel Atmosphere** (`#eef2f6`, `#fbf6ea`, `#f4f6ee`): ambient page gradients only—not button fills.

### Named Rules

**The No Fill Button Rule.** Primary actions never use `bg-emerald` or solid accent fills. Buttons stay transparent with **no border**; affordance on quick compare is **icon scale on hover** only.

**The Dot-Not-Badge Rule.** State colors appear as small dots, queue badges, or ticket ticks—not full-width colored banners.

## Typography

**Body font:** Sarabun (`--font-sarabun`, weight 400 only, Thai + Latin subsets loaded in `src/app/layout.tsx`).

**Numeric font:** Inter (`--font-inter`, weight 400, `font-variant-numeric: tabular-nums`, class `.num`).

**Character:** Friendly procurement desk—never “startup bold”. Headings use the same weight as body; hierarchy comes from size and color, not weight.

### Hierarchy

- **Display** (400, `text-xl` → `md:text-2xl`, `leading-6` + `min-h-6`, icon slot `size-6`): page titles (`PageHeader` `h1`).
- **Title** (400, `text-lg`): section titles, empty states.
- **Body** (400, `text-base`, relaxed leading): primary copy; cap width ~`max-w-lg` for leads.
- **Label** (400, `text-sm` / `text-xs`, `text-muted`): eyebrows, field labels, ticket captions.
- **Compact** (400, `0.8125rem`): project expense grid readouts.
- **Dense** (400, `0.6875rem` / `11px`): PO line metrics, default-company badge, format-panel compact controls.
- **Numeric display** (400, Inter, `text-[1.35rem]`–`1.85rem`, leading none): unit prices in `PriceTicket`.

### Named Rules

**The Single Weight Rule.** Global guard in `globals.css` forces 400 on `h1–h6`, `button`, `label`, `.num`. Do not add `font-medium`, `font-semibold`, or `font-bold` to UI.

**The Thai-First Rule.** `lang="th"` on `<html>`; body copy in Sarabun. Inter is for numbers and queue counts only.

## Layout

**Spatial model:** centered main column `max-w-6xl`, with desktop offset for fixed sidebar (`md:pl-[18.5rem]`). Home (`/`) uses `.bento-home` dense 6-column grid from `md+`. Content padding `px-3` mobile, `md:px-5`, bottom padding for mobile nav.

**Chrome:**

- Desktop: fixed glass sidebar `w-60`, top header bar `h-14`, both `rounded-[22px]`–`28px`.
- Mobile: `MobileBar` + bottom `glass-pill` nav with safe-area inset; pill shrinks to icon-only after `scrollY > 12`.

**Density:** card padding `p-4`; controls `min-h-12` (48px) with `--touch-min: 44px` on nav icons. Main routes use full-width tiles on small screens.

**Motion:** Framer via `AppMotion` / `motion-provider.tsx` — `MotionConfig reducedMotion="user"`. Tokens: `--motion-ease-out`, `--motion-layout-ms` 280ms, `--motion-overlay-ms` 260ms. **Route:** `RouteMotion` (spring ~460/40, fade + 6px slide). **Mobile nav:** แท็บที่เลือกใช้ `nav-item-active` (สี `--emerald`); ย่อ/ขยายชิป ~280ms. **Overlays:** `DismissibleOverlay` + `AnimatePresence` (scrim ~220ms; panel tween 260ms / exit 200ms). **Folds:** `.lnw-fold` grid-rows. **Buttons:** hover scale stays CSS (`--icon-hover-scale` 1.14; dense 1.22).

## Elevation & Depth

**TypeUI layered glass.** Depth is conveyed by blur intensity (light 10px, medium 18px, heavy 28px), semi-transparent white fills (48–78%), and soft elevation shadows—not iOS-style liquid gradients.

Flat-at-rest surfaces use `.glass` / `.glass-card` / `.glass-chip`. `.glass-btn` stays **transparent, borderless**. Mobile pill uses **liquid glass**; quick-compare controls scale icons on hover.

### Blur & Fill Vocabulary

- **Overlay backdrop:** dialogs and floating cookie notices use the mobile nav blur (`--liquid-glass-shell-blur`, 6px) on the layer behind them. Stacked dialogs blur the lower dialog. Inline status banners soften only their own surface, keeping the surrounding form readable and interactive.
- **Light** (`--glass-blur-light`): chips, inputs, status pills.
- **Medium** (`--glass-blur-medium`): buttons, mobile bar, default `.glass`.
- **Heavy** (`--glass-blur-heavy`): sidebar/header chrome (`.glass-chrome`), cards, hero.
- **Edge light** (`--glass-edge`): `rgba(255,255,255,0.38)` on pastel backdrop.
- **Ticket best / warn**: tinted soft shadows on glass cards, not nested gray shells.

### Named Rules

**The Glass Not Gray Rule.** Avoid nested gray cards on colored backgrounds. One glass layer per grouping; use spacing to separate, not another card shell.

**The Reduced Transparency Fallback Rule.** `@media (prefers-reduced-transparency: reduce)` swaps glass to opaque `#f8fafc` with simple borders—never leave unreadable blur.

## Shapes

Soft **superellipse corners**: controls at `rounded-[1.25rem]` (20px), cards at `rounded-3xl` (24px), hero/sidebar at 28px, chips/pills at `rounded-full`.

Borders are light white or `glass-edge`, often 1–1.5px. `PriceTicket` uses a perforated dot strip (`radial-gradient` tick marks)—signature “receipt” silhouette.

Nav items: `border-radius: 16px` inactive (`glass-btn-ghost`); active `nav-item-active` has no fill or border (สี `--emerald`). Mobile: `liquid-glass-pill` เท่านั้น — ไม่มี `liquid-glass-blob`.

## Components

### Scrollbars

- **Classes:** `.lnw-scrollbar-h` (แนวนอน — แถบการ์ดนำเข้า ฯลฯ), `.lnw-scrollbar-v` (แนวตั้ง)
- **ลักษณะ:** track โทน line อ่อน, thumb โทน emerald มน pill — `scrollbar-width: thin` + WebKit pseudo-elements ใน `globals.css`
- ใส่ padding ด้านล่างเล็กน้อยในพื้นที่เลื่อนแนวนอนเพื่อไม่ให้ thumb ชิดเนื้อหา

### Hover hints (tooltips)

- **Baseline:** พื้นหลัง **ขาวทึบ** (`#fff`) — ห้ามใช้ canvas โปร่งใสหรือ glass blur เป็นพื้นป้าย
- **Class:** `.glass-hint-tooltip` ใน `globals.css` — pill บรรทัดเดียว (`nowrap`), `border-line`, `text-muted`, เงาอ่อน. สูตรคำนวณใช้ `--formula` ซึ่งตัดบรรทัดได้
- **Composition:** `GlassHint` (`glass-hint.tsx`) หรือ `GlassHintIconButton` ใน `ui.tsx` — ห้าม one-off `group/glass-hint`
- **ช่วยเหลือ:** แสดงเมื่อ `@media (hover: hover)`; ปุ่มต้องมี `aria-label` เสมอ (มือถือ)

### Buttons

- **Shape:** `rounded-[1.25rem]` (20px), `min-h-12`, `px-4`, class `spring` + `touch-manipulation`.
- **Primary / danger:** `glass-btn glass-btn-emphasis` — transparent, borderless.
- **Quiet:** `glass-btn glass-btn-quiet` — transparent, borderless.
- **Confirm (รับทราบ / ยืนยัน):** `glass-btn-confirm` — ข้อความสีเขียว (`--emerald-ink`), hover สเกลผ่าน `.glass-btn-label`.
- **Danger (ลบ):** `glass-btn-danger` — ข้อความสีแดง (`--color-destructive`).
- **Cancel (ยกเลิก):** `glass-btn-cancel` / `Button variant="cancel"` — ข้อความสีเข้ม (`--color-foreground`); ใช้เฉพาะการยกเลิก/ปิดงาน ไม่ใช่ «กลับไปแก้ไข» หรือปุ่มเพิ่มข้อมูล.
- **`Button` (`ui.tsx`):** ห่อข้อความใน `.glass-btn-label` เพื่อให้ hover สเกลครบทุกปุ่มข้อความ.
- **All `glass-btn`:** hover scales direct children + `.glass-btn-label` ด้วย **`--icon-hover-scale` (1.14)** — no fill, border, or lens.
- **Quick compare / แผงแน่น:** **`--icon-hover-scale-dense` (1.22)**.
- **Focus:** `focus-visible:outline-2 outline-offset-2 outline-emerald` (`focusRing` export).
- **Disabled:** `opacity-45`, no transform.
- **Active:** scale `0.98`, slight opacity dip (`.glass-btn:active`).

### Inputs

- **TextInput:** `glass-chip min-h-12 rounded-2xl px-3 text-base`; focus uses emerald outline plus a light emerald ring (see `TextInput` in `src/components/ui.tsx`).
- **Field label:** `text-sm text-ink`, `mb-1.5`.

### Cards / Containers

- **Card:** `glass-card rounded-3xl p-4`.
- **Empty state:** centered `Card` + bare `LucideGlyph` (`text-ink`, no chip/well behind glyph).

### Chips / Status

- **Status chips:** `status-chip-warn` on glass surfaces (e.g. callout `Card` on home).
- **Queue badge:** `glass-chip` pill on nav icon, `text-[10px]`, Inter nums.

### Navigation

- **Desktop sidebar links:** `nav-item` + `glass-btn-ghost`; active adds `nav-item-active`.
- **Mobile pill:** `.liquid-glass-pill.glass-pill`; icon-only (`aria-label` on each tab); แท็บปัจจุบันไอคอนสีฟ้า. เลื่อนลง → `data-nav-chip` วงกลมไอคอนเดียว; เลื่อนขึ้นหรือแตะ → ขยายเต็ม (~280ms CSS).
- **Skip link:** `sr-only` → visible on focus with white bg.

### Links / Tiles

- **GlassTextLink / PrimaryCtaLink / IconAction*:** `glass-btn` quiet or emphasis; icons via `LucideGlyph` only — **no** secondary glass behind glyphs (CTA glass is the touch target).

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
- **Don't** reintroduce **liquid-glass** gradients, thick white borders, or heavy multi-layer iOS shadows — superseded by TypeUI glassmorphism.
- **Don't** add `font-medium`/`bold` for hierarchy; use size and `text-muted` instead.
- **Don't** treat `design-system/lnwcost/tokens.json` as runtime truth when it conflicts with `globals.css` / `tokens.css`.
- **Don't** use emoji or unapproved Simple Icons as UI decoration.
- **Don't** put glass/chip wells behind Lucide or Simple glyph icons (bare `currentColor` strokes only).
