# AI-04D — Assistant modes and knowledge release readiness

The static preview remains available at /assistant/. On the authenticated loopback QA server, arbitrary synthetic questions require AI_LOCAL_DYNAMIC_MOCK=true, AI_PROVIDER=mock and the existing AI_LOCAL_ASSISTANT, AI_INTERNAL_TEST and AI_ADULT_SYNTHETIC_TEST opt-ins (all true). The existing local assistant launcher serves the built static export. CI, test and production launch exclusions still apply. With the dynamic flag off, the legacy restricted mock remains available. Live Groq retains the seven questions and fixed follow-up. Combining the dynamic flag with Groq fails at startup. No key is needed for mock QA.

Dynamic mode accepts bounded free text from the authorized local operator. Synthetic-only describes the indexed fixtures and the operator's testing obligation. There is no automatic detector for personal data. The server binds dynamic mode to the built-in mock function, authorizes the cookie and origin, checks epoch, validates the turn and runs deterministic routing and scoped retrieval. Ties clarify. Missing evidence returns locally. Follow-ups reuse the current evidence. Domain switches select fresh evidence. Cancellation aborts pending work and a retry reuses the request ID. Reset rotates the epoch. Reloading an existing conversation requires reset. Mock replies are deterministic evidence-display fixtures and do not establish instructional quality.

The AI-04C.2 patch reconstructed the exact eight-file working tree from 6a8bdde. Host-selected exercise lookup checks visibility, stage and byte budget, including cache identity. Ranking changes were confined to general retrieval. The previous replay check used revision alone to detect superseded replies. Replay now also checks current lesson, scope, exercise and committed stage.

## Educator review and provenance

[Review all 24 authored passages](AI-04D-EDUCATOR-REVIEW.md). The packet is offline and is outside all runtime indexing and static export paths. Each record reproduces the draft and carries an editorial reading pointer, a development question and unsigned review fields. The curation schema currently uses sourceId for the citation and the rights-bearing origin. For these drafts it identifies a candidate supporting book. Clearing a book cannot establish authorship or rights for a Jalees explanation. Before promoting any entry, register its actual project-authored source and rights basis, separate supporting references in the review metadata, verify edition/locator and rebind the review digest. No schema migration or approval was applied in this phase.

## Frozen development inputs

The following SHA-256 values identify UTF-8 evaluation files with LF line endings. Keep them as development sets. An independent Arabic educator should author and label new prompts after corpus freeze, including ambiguity, unsupported requests, multiple relevant sources and evidence sufficiency.

| File under knowledge/evaluation | SHA-256 |
| --- | --- |
| curated-draft-cases.json | ed3159ee6d7ebf717eb18a6d66166d955abdb51be3b54de9b64d22e7677f1618 |
| draft-cases.json | 2de060dfd2a65255487f16c997a89576bdb3de73e08e282ce42eca1f7b768f7e |
| pilot-routing.json | 260b0f7d3190c11f4d50f6d0996558fe919313dfee9db6fe61108756d3d3e0a1 |
| retrieval-challenge.json | de146aa1f5bd29c65077dc6e6ba7ca032117731933c582a2b7562afcc9c2bff5 |

## Verification

On supported Node 24.22.3, strict typecheck, lint, 74 tests, audit, evaluation, both loopback mock benchmarks and the 15-page production build passed. General routing 41/42, top-1 and inclusion 38/42, paraphrases 21/21, host-bound openings 3/3, negative controls 5/5, 15 isolation checks, zero observed scope/budget violations and zero external provider calls. Search p95 0.471 ms over 110 mixed-cache searches. The audit found 24 drafts, eight candidate references and zero approvals.

Chrome checked static preview and dynamic mock at widths 1280 and 390, including theme toggle, horizontal overflow, visible mascot transitions and a free-form grammar question followed by an ambiguous query. Browser requests were restricted to loopback. Automated regressions cover cancellation and stale completions. Browser checks did not exercise a live provider.
