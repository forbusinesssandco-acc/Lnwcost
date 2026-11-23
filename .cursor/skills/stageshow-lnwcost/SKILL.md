---
name: stageshow-lnwcost
description: >-
  Use Stageshow (benjitaylor/skills) for Lnwcost marketing illustrations, OG
  shots, and animated product demos — mapped to pastel glassmorphism and Thai
  Operate copy. Not for live App Router screens (those stay Impeccable + real
  components).
---

# Stageshow × Lnwcost

## When to use

| Use Stageshow | Use Impeccable + `src/` instead |
|---|---|
| `public/og.png`, social cards, landing hero stills | `/`, `/capture`, `/compare`, `/queue`, `/settings` |
| Animated cursor walkthrough for docs or README | Any screen the user operates in the PWA |
| Bento / feature grid **illustrations** | `Button`, `Card`, `glass-btn` in production UI |

Read the upstream skill first: `.agents/skills/stageshow/SKILL.md` (also `.cursor/skills/stageshow/SKILL.md`).

## Project look (mandatory)

1. Import `design-system/stageshow/lnwcost-look.css` in every Stage.
2. Use `<Stage className="look-lnwcost" theme="glass" palette="accent" ...>` unless the brief is explicitly dark; then keep `look-lnwcost` and set `theme="dark"` with the same accent tokens.
3. Copy Thai labels from real routes (`หน้าหลัก`, `อัปโหลด`, `เทียบราคา`, `คิว`, `ตั้งค่า`, `ราคาต่อหน่วย`, `บันทึก`).
4. **No** purple gradients, sparkles, or marketing-SaaS palettes. **No** Simple Icons brand marks in demos.
5. Status uses **dots** (emerald / amber), not solid button fills — same as `DESIGN.md`.

## Gold examples to start from

| Goal | Upstream example | Why |
|---|---|---|
| Frosted procurement UI | `finder-glass` | Glass over color field |
| Glass specimen | `glass` | Surface steps |
| Short hero gesture | `hero-demo` | Beats + cursor |
| Feature card still | `static-card` | Hierarchy + crop |
| Compare / table story | `table-edit` or `choreography` | Numbers change in place |

Copy the example folder per upstream workflow; swap look file and copy.

## Kit location

- **Installed skill:** `.agents/skills/stageshow/kit/`
- Copy `kit/` into `design-system/stageshow/kit/` only when you add a durable demo in-repo (then fix imports to that path).
- Film with upstream scripts from `.agents/skills/stageshow/` (`npm install` + `npm run dev` in that directory).

## Token crosswalk

| Lnwcost (`globals.css`) | Stageshow |
|---|---|
| `--canvas` | `--ss-canvas` |
| `--glass-fill-strong` | `--ss-surface` / `--ss-raised` |
| `--emerald` | `--ss-accent` |
| `--amber` | `--ss-warning` |
| `--ink` | `--ss-text-strong` |
| Sarabun / Inter | `--ss-font` / `--ss-mono` |

Full preset: `design-system/stageshow/lnwcost-look.css`.

## Conflicts

- **Impeccable** and `DESIGN.md` win on all Operate app UI.
- Stageshow output is **illustration**; never ship it as the app shell without wiring into Next.js routes.
- Lucide in kit is fine; match `src/components/icons.tsx` metaphors where possible.

## Install / update

```powershell
cd c:\Projects\Lnwcost
npx skills add benjitaylor/skills --skill stageshow -y
```