# AI-05A — Guided Educational Majlis

The guided engine runs only in the authenticated loopback dynamic-mock application. Start the existing local assistant with its adult/internal synthetic test flags, AI_PROVIDER=mock and AI_LOCAL_DYNAMIC_MOCK=true. Claim the one-time launch link, then follow **اختر جليسك** to the local Majlis. Select a mentor card and use **ابدأ التمرين المحدد**. The host chooses the synthetic exercise. The extra panel is an internal QA interface pending educator and interaction-design review.

## State and teaching sequence

One in-memory session is bound to the operator, browser grant and epoch. The host owns the session UUID, mentor, exercise, lesson, objective and learner level. QA uses foundation level. The engine also supports an advanced inference prompt. Mutable state contains revision, stage, total and stage-local attempts, capped hint level, actual hint count, learner evidence, stage notes, completed stages and completion. The learner supplies an action, response and optional quotation. The response schema exposes public exercise text and teaching prompts. The learner cannot submit a stage, source, rubric or approval.

| Stage | Observable transition |
| --- | --- |
| Rapport | Explicit readiness after a mentor-specific introduction. |
| Prior knowledge | A relevant recollection or an explicit statement of uncertainty opens the exercise. |
| Observation | Identify a verbatim word or phrase in the visible passage. |
| Analysis | Offer a new explanation anchored to the quotation with a stated relationship. Supported responses proceed directly to inference. |
| Scaffolding | Requested help or repeated partial explanations lead to guided analysis. Hints are capped at two per stage. A supported relationship completes analysis and the scaffolding step. |
| Independent inference | Submit a distinct reading and evidence. Multiple readings can satisfy the same observable criteria. |
| Formative feedback | The application acknowledges the claim and evidence and asks for a distinct clarification. |
| Reflection | Name a reading strategy for another text. The summary lists actual completed stages, learner contributions, distinct evidence and hints used. |

Checks establish surface evidence use. They cannot establish scholarly correctness or distinguish all irrelevant Arabic sentences. Missing or mismatched quotations, copied explanations, unsupported claims and recognized requests for a full solution cannot trigger the analytical transition. A request for help can be repeated without consuming unlimited hints. The mock renders a bounded first hint from visible evidence; its output cannot authorize a transition. No external inference or student persistence is involved.

## Mentor and session boundaries

Each mentor owns one authored QA fixture. Al-Jurjani compares two sentence arrangements; al-Jahiz considers a visitor's need for clear instructions; Ibn Tabataba reads a prose image and its coherence. The simulations make no historical quotations or metrical claims. The host checks the exercise, lesson, mentor binding, synthetic mode, reading stage and 1400-byte evidence budget. The fixtures are independent of the 24 editorial drafts. The legacy four-stage demo, its existing ARVP callers, stage numbering and approved static selection experience remain available. The new engine has named educational stages and an optional scaffolding branch.

The local Fastify routes use the existing host, origin, cookie and synthetic-index gates. They reject extra body fields, stale revisions, foreign sessions and changed replays. Turns run on a copy and commit after cancellation checks. Retry of the latest identical turn is idempotent. A client cancellation after server commit can recover the committed reply by retrying the same ID. Reset invalidates the session ID; general-session epoch rotation invalidates the guided session at the next request. Reconnecting to the current session restores the authoritative view. Restricted live Groq has no guided routes.

## Knowledge provenance migration

All 21 explanations and three mentor exercises now identify **jalees-project** as their actual origin, with contentKind and a project-local locator. The historical book moved to supportingReference.id. verifiedLocator is null on all drafts. Tentative reading pointers remain in editorial-notes.json and the [educator packet](AI-04D-EDUCATOR-REVIEW.md). Each draft version advanced to 3; passage bodies were checked against Git. A project origin record can be absent while drafting. Promotion requires a scoped, rights-cleared origin with a verified edition, a checked supporting reference and locator, and a scientific review bound to the canonical entry and both source records. A change to the supporting record invalidates the digest. Legacy entries with a single actual source retain their original parsing and review digest. No project rights declaration, source approval or reviewed passage was created.

## Local verification and release gates

The pre-change tree reproduced 74 passing tests. The final suite covers supported and partial responses, incorrect quotations, optional scaffolding, progressive hints, independent readings, one-time cancellation and retry, ownership, reset, replay, all three scopes and provenance. Chrome exercised a full guided session including cancellation/retry and summary, all mentor openings, mobile and desktop layouts, theme switching and the existing static and dynamic assistant. The loopback benchmarks still measure the existing ARVP transports, not learning effectiveness.

Release work requires an educator-validated progression rubric and independent Arabic examples, especially unsupported and alternative interpretations; reviewed public exercises; verified source locators and origin rights; and an approved learner-facing interaction design. The mock phase has no production authentication, durable student record or unrestricted live access.
