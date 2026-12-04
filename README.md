# Jalees — Shiraa 2026
Arabic educational platform for guided literary dialogue. The standalone Next.js application has a verified local production build. See docs/STATUS.md for the checks and deployment status.

## Local setup
Use Node.js 24.22.3 and pnpm 10.34.9 to reproduce the verified build. Run `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`. Use `pnpm dev` locally.

## Render (after successful build)
Static Site, root `.`, build `pnpm install --frozen-lockfile && pnpm build`, publish `out`. Configure matching Node/pnpm versions. No SPA catch-all rewrite; Next.js exports route directories. Verify direct routes and live URL.

## Scope
Landing, theme switch, character selection. Other links disclose unavailable features. No live AI, auth, database, debate, voice. Public visual and local display data only. See AGENTS.md and docs/STATUS.md.
