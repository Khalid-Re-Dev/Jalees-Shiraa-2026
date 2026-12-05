# UX-01 — Mascot motion v2

Replaces the starter motion only; all eight aligned original-art WebP assets and the original SVG are unchanged. No GIF, video, animation dependency, or vector tracing.

Motion: decode the next frame before transition; fade the current single face to 35% in 80 ms, swap, fade in over 160 ms with a restrained 1px / 1% settle. No overlapping eyes, stable layout, no continuous bounce. New requests supersede old ones. Reduced-motion users get the decoded frame directly. Do not delay sending or showing validated replies for animation. Keep status text separate, accessible and immediate. Do not map wrong answers to anger.

Copy `public/mascot`, `src/components/jalees/mascot.tsx`, `src/components/jalees/mascot.module.css`, `src/lib/jalees/mascot-state.ts`, `tests/mascot.test.mjs`, and this README into the synced `feat/ai-knowledge-mascot` branch. The preview directory is optional and should stay out of production. No existing routes are replaced. Run typecheck, lint, tests, build and browser checks before commit. The component is not mounted on the landing page; mount in the future assistant UI only. The parent controls expression via confirmed events, not model free text.

Standalone HTML preview and pure event mapping are separate from full Next.js integration. See conversation for actual verification results.
