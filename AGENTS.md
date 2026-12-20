<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Tiba Health project rules (canonical)

Before editing anything, read `STRUCTURE.md` §0–§4 — it is the single source of truth for architecture, layer rules, naming, the comment contract and the documentation-sync checklist.

- **Layer boundaries are lint-enforced** in `eslint.config.mjs` (mirrors `STRUCTURE.md` §2). Keep both in sync. Only `src/server/db/**` imports `node:sqlite`/`pg`; repositories are the only SQL layer; actions authorise + validate + orchestrate; components call actions only; `src/lib/auth.ts` may import only `@/server/repositories/adminUsers` from the server layer.
- **Comment contract** (`STRUCTURE.md` §3): every `src/**` file opens with a `Layer / Purpose / Rules / Used by` header placed after `"use client"` / `"use server"` (which must stay line 1); every exported symbol has a JSDoc comment; long files use `// --- Section ---` dividers. Comments in English; UI copy stays Kiswahili.
- **Verification gate**: `npx tsc --noEmit` → `npm run lint` → `npm run build`.
- **Doc propagation**: when a rule, schema, permission, env var, route or feature changes, follow the table in `STRUCTURE.md` §0 so `README.md`, `TECH.md`, `PRODUCT.md`, `CHEATSHEET.md` and `.env.example` stay in sync.
