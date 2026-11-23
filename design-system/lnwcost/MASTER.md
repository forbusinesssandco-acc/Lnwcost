# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** Lnwcost
**Generated:** 2026-11-22 09:30:01 (tokens reconciled with shipped UI)
**Category:** Procurement / unit-price comparison (B2B productivity PWA)
**Token files:** `tokens.json` (W3C Design Tokens Community Group JSON).

### Shipped overrides (authoritative over auto-generated palette)

- **Typography:** Sarabun (Thai body) + Inter (tabular numbers) via `next/font` — not Plus Jakarta.
- **Visual language:** Pastel glassmorphism (TypeUI blur/opacity tiers) + ambient pastel radials (`globals.css`).
- **Tokens:** `tokens.css` matches `--emerald`, `--amber`, `--canvas` in `src/app/globals.css`.
**CSS variables:** `tokens.css` (`:root` custom properties).
Token files are master-level only; `--page` overrides do not emit tokens.
**Design Dials:** Variance 4/10 (Balanced / Modern) | Motion 4/10 (Standard) | Density 7/10 (Standard)

---

## Global Rules

### Color Palette

| Role | Hex | CSS Variable |
|------|-----|--------------|
| Primary | `#5c7c99` | `--color-primary` |
| On Primary | `#3e5870` | `--color-on-primary` |
| Secondary | `#73865a` | `--color-secondary` |
| On Secondary | `#4e5c38` | `--color-on-secondary` |
| Accent | `#c49a4a` | `--color-accent` |
| On Accent | `#7a6230` | `--color-on-accent` |
| Background | `#ffffff` | `--color-background` |
| Foreground | `#3f4d5e` | `--color-foreground` |
| Card | `rgba(255,255,255,0.74)` | `--color-card` |
| Card Foreground | `#3f4d5e` | `--color-card-foreground` |
| Muted | `#e3e8f0` | `--color-muted` |
| Muted Foreground | `#5c6778` | `--color-muted-foreground` |
| Border | `rgba(255,255,255,0.38)` | `--color-border` |
| Destructive | `#d48484` | `--color-destructive` |
| On Destructive | `#6b3333` | `--color-on-destructive` |
| Ring | `#5c7c99` | `--color-ring` |

**Color Notes:** **Brand trio** (marks): slate `#5c7c99`, olive `#73865a`, amber `#c49a4a`. **Semantic tones** (status/compare chips in `globals.css`): positive `#cde8d8`, warn `#f3e2b8`, danger `#f5d0d0` — shared by QC readouts and thumbnail corner chips. **Semantic inks:** `--ok`, `--color-destructive`, `--amber-ink`. Text on chips stays `--ink`. Surfaces are glass, not solid brand fills. Runtime: `src/app/globals.css`.

### Typography

- **Heading Font:** Sarabun (weight 400)
- **Body Font:** Sarabun (weight 400)
- **Numeric Font:** Inter (weight 400, tabular)
- **Mood:** calm procurement desk, pastel glass
- Loaded in `src/app/layout.tsx` via `next/font` — not Plus Jakarta Sans.

### Spacing Variables

*Density: 7/10 — Standard*

| Token | Value | Usage |
|-------|-------|-------|
| `--space-xs` | `4px` / `0.25rem` | Tight gaps |
| `--space-sm` | `8px` / `0.5rem` | Icon gaps, inline spacing |
| `--space-md` | `16px` / `1rem` | Standard padding |
| `--space-lg` | `24px` / `1.5rem` | Section padding |
| `--space-xl` | `32px` / `2rem` | Large gaps |
| `--space-2xl` | `48px` / `3rem` | Section margins |
| `--space-3xl` | `64px` / `4rem` | Hero padding |

### Shadow Depths

| Level | Value | Usage |
|-------|-------|-------|
| `--shadow-sm` | `0 1px 2px rgba(0,0,0,0.05)` | Subtle lift |
| `--shadow-md` | `0 4px 6px rgba(0,0,0,0.1)` | Cards, buttons |
| `--shadow-lg` | `0 10px 15px rgba(0,0,0,0.1)` | Modals, dropdowns |
| `--shadow-xl` | `0 20px 25px rgba(0,0,0,0.15)` | Hero images, featured cards |

---

## Interactive baseline (shipped)

| Surface | Rule |
|---------|------|
| `glass-btn` | Transparent, no border/shadow at rest |
| Hover (pointer) | Scale direct children + `.glass-btn-label`: `var(--icon-hover-scale)` (**1.14**) |
| Quick compare / dense UI | `var(--icon-hover-scale-dense)` (**1.22**) |
| Mobile nav | `liquid-glass-pill` + `liquid-glass-blob` (`--liquid-glass-*`) |

Canonical CSS: `src/app/globals.css`. Narrative: `DESIGN.md`.

## Component Specs

### Buttons

```css
/* Shipped: src/app/globals.css — transparent buttons; liquid glass for pill + quick-compare hover */
.btn-primary {
  /* glass-btn glass-btn-emphasis */
  background: transparent;
  color: #3f4d5e;
  border: none;
  border-radius: 20px;
  min-height: 48px;
  font-weight: 400;
}

.btn-quiet {
  /* glass-btn glass-btn-quiet */
  background: transparent;
  border: none;
  border-radius: 20px;
  min-height: 48px;
  font-weight: 400;
}

/* Quick compare: icon scale on hover. Mobile: --liquid-glass-* pill/blob */
```

### Cards

```css
.card {
  /* glass-card */
  background: rgba(255, 255, 255, 0.74);
  border: 1px solid rgba(255, 255, 255, 0.38);
  border-radius: 24px;
  padding: 16px;
  backdrop-filter: blur(28px) saturate(1.28);
  box-shadow: 0 8px 32px rgba(58, 82, 120, 0.08);
}
```

### Inputs

```css
.input {
  /* glass-chip */
  padding: 12px;
  border: 1px solid rgba(255, 255, 255, 0.38);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.48);
  backdrop-filter: blur(10px) saturate(1.2);
  font-size: 16px;
  color: #3f4d5e;
}

.input:focus {
  outline: 2px solid #5c7c99;
  outline-offset: 2px;
}
```

### Modals

```css
.modal-overlay {
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
}

.modal {
  background: rgba(255, 255, 255, 0.74);
  border: 1px solid rgba(255, 255, 255, 0.38);
  backdrop-filter: blur(28px) saturate(1.28);
  border-radius: 16px;
  padding: 32px;
  box-shadow: var(--shadow-xl);
  max-width: 500px;
  width: 90%;
}
```

---

## Style Guidelines

**Style:** Flat Design

**Keywords:** 2D, minimalist, bold colors, no shadows, clean lines, simple shapes, typography-focused, modern, icon-heavy

**Best For:** Web apps, mobile apps, cross-platform, startup MVPs, user-friendly, SaaS, dashboards, corporate

**Key Effects:** No gradients/shadows, simple hover (color/opacity shift), fast loading, clean transitions (150-200ms ease), minimal icons

### Page Pattern

**Pattern Name:** Product Demo + Features

- **Conversion Strategy:** Use an interactive demo only when it explains value better than static media. Provide captions, transcript, visible play/pause controls, and a non-video fallback; do not autoplay under reduced motion. Pause media when offscreen or hidden and keep the final product state available as static content.
- **CTA Placement:** Video center + CTA right/bottom
- **Section Order:** Hero > Product video/mockup (center) > Feature breakdown per section > Comparison (optional) > CTA

---

## Motion

**Stagger List** (Standard) — Trigger: load or scroll | Duration: 300-450ms | Easing: `back.out(1.4)`

```js
gsap.from('.grid-item', { opacity: 0, scale: 0.92, y: 16, duration: 0.4, stagger: { each: 0.06, from: 'start', grid: 'auto' }, ease: 'back.out(1.4)' });
```

**Framework notes:** grid: 'auto' lets GSAP infer rows/columns from a CSS grid layout for a natural wave stagger; Use matchMedia('(prefers-reduced-motion: reduce)') to skip non-essential motion and render the final state immediately

- ✅ Combine with from: 'center' for a bento-grid layout to draw the eye inward first
- ❌ Don't use back.out on dense data tables; the overshoot reads as sloppy on informational UI
- ⚡ Group DOM writes; avoid interleaving layout reads (getBoundingClientRect) between staggered tweens

---

## Anti-Patterns (Do NOT Use)

- ❌ Complex onboarding
- ❌ Slow performance

### Additional Forbidden Patterns

- ❌ **Emojis as icons** — Use SVG icons (Heroicons, Lucide, Simple Icons)
- ❌ **Missing cursor:pointer** — All clickable elements must have cursor:pointer
- ❌ **Layout-shifting hovers** — Avoid scale transforms that shift layout
- ❌ **Low contrast text** — Maintain 4.5:1 minimum contrast ratio
- ❌ **Instant state changes** — Always use transitions (150-300ms)
- ❌ **Invisible focus states** — Focus states must be visible for a11y

---

## Pre-Delivery Checklist

Before delivering any UI code, verify:

- [ ] No emojis used as icons (use SVG instead)
- [ ] All icons from consistent icon set (Heroicons/Lucide)
- [ ] `cursor-pointer` on all clickable elements
- [ ] Hover states with smooth transitions (150-300ms)
- [ ] Light mode: text contrast 4.5:1 minimum
- [ ] Focus states visible for keyboard navigation
- [ ] `prefers-reduced-motion` respected
- [ ] Responsive: 375px, 768px, 1024px, 1440px
- [ ] No content hidden behind fixed navbars
- [ ] No horizontal scroll on mobile
