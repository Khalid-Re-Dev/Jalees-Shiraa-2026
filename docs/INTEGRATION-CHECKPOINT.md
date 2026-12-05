# Integrated engineering checkpoint

## Baseline and recovery

Branch feat/ai-knowledge-mascot, HEAD 6a8bdde, Windows, Node 24.22.3, pnpm 10.34.9. The input comprised 42 modified and ten new files. The AI-05B cumulative patch applied to HEAD in an isolated Git index and matched the working tree, including untracked implementation files. Independently applying the four incremental patches produced the same Git tree, cf48b8f2d3b153c2e88767ca8c9a1361f492ae95. The preceding phase recorded 80 passing tests. Before editing, a recoverable cumulative patch and SHA-256 inventory of affected working files were saved outside the repository. Alternate indexes preserve the operator's actual staging area.

## Cumulative review

| Boundary | Finding and disposition |
| --- | --- |
| High priority — live input | The local browser gateway enforced a fixed allowlist. The separately launched internal Fastify service authenticated its bearer and checked synthetic knowledge for Groq, but accepted free text. The environment-launched service now checks the same exact prompt list before handling messages in either route. The legacy smoke harness now selects an existing allowed prompt. An offline regression verifies both rejections and zero provider invocations. |
| Important — guided reset | The guided session ID changed on restart, but reset left the start epoch reusable. A delayed start carrying the old epoch could recreate a discarded session. Guided reset now rotates its own epoch, while parent reset still invalidates the child. The UI consumes the returned epoch. The regression checks stale start denial and successful fresh start. |
| General and guided state | General evidence scope and request fingerprints bind the exercise, lesson and domain. Revision and committed stage guard replay. Guided turns check owner, session, revision and canonical request identity as implemented by the request digest; work is copied before commit and cancellation rechecked. Busy guards prevent overlapping turns. A retry can recover a committed reply after the browser stops waiting. |
| Retrieval | Arabic signals route without an intent-provider call. BM25 expansion and definition weighting remain general-domain features; mentor/lesson/stage eligibility applies before returning a selected exercise. Cache keys include visibility, version, exercise and byte budget. Development performance and isolation checks remain stable. |
| Educational progression | The trusted host chooses one synthetic exercise per mentor. Application events control stages, bounded hints, optional scaffolding, summary and completion. A locally anchored interpretation is a surface judgment. Concise or novel wording can be held, and off-topic assertions can still reuse relevant vocabulary. |
| Provenance | Authored entries bind the project origin separately from a supporting book. Promotion requires cleared origin, checked supporting reference/locator and a matching review digest. All 24 drafts remain isolated. The editorial diagnostic operates outside the runtime loader. |
| Privacy and production | Loopback, host/origin checks, one-time browser grant, scoped HttpOnly cookie, synthetic-index gates and explicit mock opt-in remain. General, guided and public preview states are separate. Reset, revisions and memory-only storage are QA measures. Production identity, persistence, deployment and durable erasure remain pending. |
| UI and maintenance | Existing RTL, motion preferences, mascot event map and mode disclosures are preserved. Static pages may contain local client path strings; the static export has no corresponding server handlers. AGENTS.md and architecture notes now describe local Fastify accurately. Optional future work includes independent accessibility review and broader Arabic counterexamples. |

## Verification

All requested commands exited 0 after corrections, including git status, whitespace checks, typecheck, lint, 81 tests, knowledge audit, retrieval evaluation, guided evaluation, both ARVP mock benchmarks and production build (15 pages). Next.js reported that it ignored a lockfile outside this repository. No external provider was contacted. Provider code paths use test doubles.

| Offline metric | Checkpoint |
| --- | ---: |
| Combined general routing / first result / inclusion | 41/42, 38/42, 38/42 |
| Development / paraphrase first result | 17/21, 21/21 |
| Host-selected mentor openings | 3/3 |
| Transition agreement | 35/36 |
| Cases expected to stay or scaffold | 27/27 |
| Negative controls / visibility checks | 5/5, 15 |
| Scope violations / budget violations / external calls | 0 / 0 / 0 |
| Mixed-cache retrieval p95 (110 samples) | 2.390 ms |
| Legacy / Fastify HTTP p95, cold | 62.338 / 88.948 ms |
| Legacy / Fastify HTTP p95, warm | 12.186 / 8.450 ms |
| Drafts / candidate sources / approvals | 24 / 8 / 0 |

Fresh Chrome smoke: landing page, RTL/width, static preview and authenticated dynamic mock at 1280 and 390; theme and mascot checks; a desktop Jurjani session with keyboard selection, reduced motion, cancellation and retry, evidence, two hints, reflection, transcript, summary, reset and start again. The smoke observed zero unexpected console errors or failed assets. Prior AI-05B evidence separately covers six completed sessions (all mentors at both widths). No live browser/provider interaction was exercised.

175 exported files were inspected for common key/token/private-key markers, internal environment names and literal session grants. Complete bodies of all 24 drafts and all 24 curated evaluation criteria were checked against decoded text assets with no matches. No API service path was emitted. Diff inspection covers authored files, dependencies, deployment manifests, binaries, debug/private files and generated artifacts. Pattern scanning is limited to recognizable indicators and cannot prove the absence of all secrets. Transcripts used for verification were synthetic.

## Commit sequence for operator approval

| Order | Patch scope | Verified resulting Git tree (not a commit) |
| --- | --- | --- |
| 1 | AI-04C.2, Arabic retrieval and trusted exercise visibility | 50363fda3ea0d1c17899d3c433958004e263400a |
| 2 | AI-04D, local dynamic mock, session safety and educator packet | c70895fd5cb0bad011e4c86335c3ee339c2449c2 |
| 3 | AI-05A, eight-stage engine and origin migration | 93924745cd8c887736965ddbcca74a871af85311 |
| 4 | AI-05B, integrated workflow and pedagogical evaluation | cf48b8f2d3b153c2e88767ca8c9a1361f492ae95 |
| 5 | Environment prompt restrictions, guided epoch correction, regressions and checkpoint/AI-06 documentation | See final external checksum inventory and verified cumulative patch. |

Apply the reviewed increments in order. Independent cumulative and incremental reconstructions and a final working-tree comparison are the acceptance checks. No commits, tags, merges, pushes or deployment are authorized here. Proposed next work is [AI-06](AI-06-PERSISTENCE-PLAN.md), subject to product, privacy and educator approval. Release also requires independent Arabic assessment, verified editions/locators and origin rights, production security/accessibility validation and approved identity/session policies.

**Decision: READY WITH DOCUMENTED LIMITATIONS.**
