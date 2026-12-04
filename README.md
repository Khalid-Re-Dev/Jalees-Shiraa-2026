# Jalees — Shiraa 2026
Arabic educational platform for guided literary dialogue. This is a standalone Next.js import candidate, not a verified release.

## Local setup
Use a Node/pnpm version compatible with package.json. Run `pnpm install` (generate a fresh lockfile), `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`. Use `pnpm dev` locally. Review and commit the generated lockfile before using frozen installs. Original lockfile is not copied because dependency graph changed.

## Render (after successful build)
Static Site, root `.`, build `pnpm install --frozen-lockfile && pnpm build`, publish `out`. Configure matching Node/pnpm versions. No SPA catch-all rewrite; Next.js exports route directories. Verify direct routes and live URL.

## Scope
Landing, theme switch, character selection. Other links disclose unavailable features. No live AI, auth, database, debate, voice. Public visual and local display data only. See AGENTS.md and docs/STATUS.md.
