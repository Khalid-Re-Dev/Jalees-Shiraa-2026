# Jalees engineering instructions
- Current approved stack: Next.js App Router, React, strict TypeScript, Tailwind CSS 4, Motion, Render. Vite migration cancelled. Fastify is the gated loopback QA backend. Supabase remains proposed.
- Inspect existing code before changing it. Preserve original visual identity, Arabic RTL, light/dark themes, components, motion presets and educational logic; avoid unrelated redesign.
- Phase 1: landing page and character selection. Other routes explicitly disclose that they are incomplete. Public pages have no live AI service, production identity, database, voice or debates. The separately launched local synthetic QA gateway supports a mock provider and restricted Groq testing.
- No Payload or Figma runtime in active source. Do not publish student records, private documents, credentials, or unauthorized assets. Never invent sources or quotations.
- Keep components modular, accessible, responsive; honor reduced motion; use design tokens. Avoid unnecessary dependencies and overengineering.
- Install dependencies, generate and commit a reproducible lockfile, verify package compatibility, typecheck, lint, run tests, build and browser checks. Never ignore TS errors or claim unexecuted tests passed.
- Preserve original archive offline; work in reviewable commits, no force push. Update docs/STATUS.md with results.
