# UX-02 · Assistant chat preview

Baseline: 512c84d02249e9a30ceda60651e8bdfdb39b3579. Route: /assistant. This is a review-only static UI preview; it is explicitly labeled in Arabic. It uses no provider, fetch, external service, browser storage, student account, internal bearer or API key. The two prepared replies are linked to the existing synthetic river fixture; other inputs return an explicit preview limitation. Failure simulation and a 650ms local timer exist only for UI review, not live latency. The source is not an approved educational reference.

The page reuses theme tokens, header, footer, icons and the imported mascot transition. It adds a responsive workspace, composer, live status, expandable synthetic evidence, send, cancellation, retry, and reset. The reducer rejects duplicate pending turns, ignores stale completions, and caps input and turn count. Each new conversation is in memory only. The existing landing and character selection are untouched, with no link from production navigation yet.

## Local review
Run pnpm dev and open http://localhost:3000/assistant/ (or use the port printed by Next). Check normal/reduced motion, both themes, 390px mobile and desktop, RTL, keyboard/IME, Enter and Shift+Enter, source disclosure, cancellation, failed request/retry, reset, unsupported input, and no network calls to AI. Then run pnpm typecheck, pnpm lint, pnpm test and pnpm build. The new route must export to out/assistant/index.html.

## Release gates
- The next step is a trusted local/server-side transport for adult synthetic testing; never expose internal bearer or Groq key in static client code. No live client integration in this commit.
- Policy drafts remain inactive. Source intake, educator review, domain routing, full dialogue stages, production identity, eligibility, privacy, durable sessions and live model evaluation remain separate tasks.
- Browser checks for this route and full design approval are pending; CI verifies build and reducer tests, not visual fidelity.
