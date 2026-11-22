<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## UI/UX (Impeccable + ui-ux-pro-max)

- **Impeccable (mandatory for frontend):** skill at `.cursor/skills/impeccable` (also `.agents/skills/impeccable`). Rule: `.cursor/rules/impeccable.mdc`. Context: `PRODUCT.md`, `DESIGN.md`, `.impeccable/surfaces/*` (one brief per route). Hooks: `.cursor/hooks.json`. Config: `.impeccable/config.json` (`buildPath: code`, design-system detector on). Live: `.impeccable/live/config.json`. Session: `.\.cursor\skills\impeccable\scripts\impeccable.cmd context --target <page>`. Pinned shortcuts: `/audit`, `/critique`. CI runs `npm test` + `npx impeccable detect src/`.
- **Lnwcost tokens:** `design-system/lnwcost/MASTER.md` and `design-system/lnwcost/tokens.css`.
- **Cursor rule:** `.cursor/rules/ui-ux-pro-max.mdc` (project-specific overrides).
- **ui-ux-pro-max skill:** `~/.agents/skills/ui-ux-pro-max` and `.agents/skills/ui-ux-pro-max`.

## Icons

- **Lucide** (`lucide-react`): navigation, actions, files — use `LucideGlyph` / `NavRouteIcon` from `src/components/icons.tsx`.
- **Simple Icons** (`simple-icons`): only slugs in `SIMPLE_ICON_ALLOWLIST` (JSON, Markdown, YAML — not company trademarks). Never add brand slugs from simpleicons.org for OAuth, sheets, or marketing.
