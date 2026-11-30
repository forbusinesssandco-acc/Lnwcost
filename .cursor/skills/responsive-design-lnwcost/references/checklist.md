# Pre-delivery responsive checklist (Lnwcost)

- [ ] **375px** — no horizontal page scroll; primary action reachable without zoom
- [ ] **768px** — sidebar / `md:pl-[18.5rem]` offset correct; no double nav
- [ ] **1024px+** — `max-w-6xl` column centered; line length readable
- [ ] Touch targets **≥ 44×44** on icon-only `glass-btn` controls (expand hit area if glyph is smaller)
- [ ] Fixed **mobile pill nav** — content bottom padding + safe-area; pill shrink (`scrollY > 12`) still tappable
- [ ] Overlays (`DismissibleOverlay`) — full viewport, z-index above nav; landscape OK
- [ ] Tables / wide sheets — intentional `overflow-x-auto` on inner wrapper, not the page
- [ ] `prefers-reduced-motion` — layout changes not tied to width/height animations
- [ ] Optional: `npx impeccable detect src/` after substantive layout edits