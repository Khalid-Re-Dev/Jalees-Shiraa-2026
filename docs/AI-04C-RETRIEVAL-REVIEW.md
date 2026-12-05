# AI-04C — Offline draft retrieval baseline

Base 1d6fd03f2d92bd991377ff341b104df8a599c5b2. Run pnpm knowledge:evaluate. Uses the same BM25, Arabic tokenization, cache and scope logic as the runtime loader, with a separate in-memory search function over editorial drafts. It never modifies approved flags, writes a runtime index, calls a model, or activates content. The runtime build and load gates remain intact. Hard checks: zero scope/quote and byte-budget violations; explicit injection case blocked; 15 mentor visibility checks. Quality metrics are diagnostic rather than silently passing an unknown target: 21 existing general scenarios, 21 additional paraphrases, 3 generic mentor openings and 5 controls. Report routed domain, top-1, expected source included under the 1400-byte budget, oracle-domain retrieval and misses. A single relevant label per question is a provisional editorial judgment, not a verified exhaustive relevance set; top-1 and recall are proxies. Timing is mixed-cache local search, not end-to-end latency. Neither set is a truly held-out educator-reviewed set. No generation or Arabic answer quality is measured.

## Review gates
- Confirm the exact wording, examples, grammatical or literary analysis, stage suitability and support for alternative readings with a qualified Arabic educator. Record corrections and independent approval on the content digest, not merely a successful retrieval score.
- Existing source registry entries are candidate supporting references. The 24 passages are authored by the project, not quotations from the eight books. Before promotion, register an actual project-authored source/edition and rights basis; keep verified supporting references distinct. Do not use the current book attribution as the source of an original exercise.
- Review specifically the nominal sentence example, the precise distinction between rhyme/روي, the scope of the grammar definitions, and whether the fresh application questions can be answered from the passage without unsupported facts. The Ibn Tabataba exercise is prose; never infer a meter. Check exact cited editions and rights separately.
- Have another reviewer label multiple relevant entries and independently write fresh questions after the corpus is frozen. Include unknown topics, prompt injection, ambiguity, follow-up, and mentor/stage visibility. Aim for at least 90% routing and 90% top-1 on a reviewed held-out general set, with zero observed scope or grounding violations; these are proposed engineering targets, not measured guarantees.
- Generic Majlis opening prompts may contain no lexical anchor; the selected lesson/exercise should be retrieved by trusted application context rather than pretending a keyword hit. Handle that in the Majlis implementation, preserving scope.
- Do not bypass the fixed local synthetic allowlist or live provider safeguards. A passing audit does not authorize release.

CI runs the offline baseline and keeps hard checks separate from exploratory quality metrics. After reading actual results, prioritize routing misses, oracle retrieval misses, false positive controls and trusted lesson selection; rerun exactly the same cases and test a fresh set before accepting improvements.

## Measured baseline (2a7ebe2)

CI run 47500613597 completed successfully, using the actual shared retrieval code and all 24 editorial drafts without creating a runtime index. Existing general scenarios: routing 14/21, top-1 10/21, expected entry returned 12/21; oracle top-1 15/21, expected entry returned 18/21. Additional paraphrases: routing 14/21, top-1 14/21, expected entry returned 14/21; oracle top-1 and expected entry returned 21/21. Combined general routing 28/42, top-1 24/42, inclusion 26/42; oracle top-1 36/42 and inclusion 39/42. Mentor generic openings retrieved 1/3, as expected for an incomplete application-context selection path. Controls 5/5, 15 isolation checks, no scope or budget violations, 110 mixed-cache search samples, p95 0.155 ms on that runner, 0 model calls. These are developmental labels, not independently validated relevance judgments.

## Routing refinement

Expand bounded Arabic cue families for morphology (root and pattern), rhetoric (derived adjectives), prosody (plural forms and scansion), criticism (coherence, aesthetic judgment), and expression (pronoun reference and connectors). No query-specific source IDs, score threshold lowering, new provider calls or content modifications. Preserve existing exact-token scoring, ties, general fallback and fixed Majlis scope. Do not infer grammatical roles from words lacking overlap with the source, or treat conventional figurative phrases as decisive by themselves. Rerun the fixed diagnostic and all previous tests; record actual before/after numbers. Since the baseline informed this change, both sets are now development sets; independent educator-labelled holdout remains mandatory. The remaining oracle misses and generic opening issues need separate improvements, not relaxed validation.

## AI-04C.2 — local measurements against 6a8bdde

| Offline diagnostic | Baseline | Final |
| --- | ---: | ---: |
| Combined general routing / top-1 / inclusion (42) | 41 / 35 / 38 | 41 / 38 / 38 |
| Original general routing / top-1 / inclusion (21) | 20 / 14 / 17 | 20 / 17 / 17 |
| Paraphrases, all three measures | 21/21 | 21/21 |
| Mentor opening top-1 | 1/3 | 3/3 with host exercise selection |
| Controls / isolation checks | 5/5 / 15 | 5/5 / 15 |
| Scope / budget violations / external calls | 0 / 0 / 0 | 0 / 0 / 0 |
| Search p95, 110 mixed-cache samples | 0.591 ms | 0.258 ms |

The combined top-1 target is met (90.5%). The original general subset alone is 81.0%. Inclusion did not improve. Timing is descriptive and susceptible to local load.

| Case | Baseline diagnosis and disposition |
| --- | --- |
| review-subject-intro | Correct grammar route, no postings matching the expected explanation. The dual ending can suggest case but does not establish syntactic role. Remains unresolved. |
| review-direct-object | Correct grammar route, no overlap between the new inflected example and the explanation. The oblique dual ending can mark accusative or genitive. Remains unresolved. |
| review-metaphor-intro | The generic image term expands to تصوير and favors simile. The passage describes metaphor but the question requires interpreting personification in a new sentence. Remains unresolved. |
| review-kinaya-intro | No explicit rhetorical cue. Default literature route excludes the intended passage, while oracle rhetoric ranks it first. Generosity alone is insufficient to route to rhetoric. |
| review-rhyme-consistency | Correct route and inclusion. The introductory passage repeats the written-letter wording. Comparative vocabulary and singular/plural expansion reorder the two. |
| review-interpretation-evidence | Correct route and inclusion. A second expression for interpretation was unweighted. Domain-scoped expansion reinforces the concept. |
| review-revision-check | Correct route and inclusion. Generic wording favored the introductory passage. Revision vocabulary and the repeated/repetition word family now favor the revision passage. |
| review-bayan-observation and review-poetry-observation | Generic opening questions lack lexical anchors in their passages. An offline host fixture selects the public exercise independently of the question and label. |

No observed miss required a larger evidence budget. The remaining coverage gap concerns transfer to unseen examples. Assess sufficiency with an Arabic educator before adding content. Query expansion is bounded and domain-specific. Definition questions also give extra weight to explicit Arabic copular definitions. Four additional developer-authored prompts and host-binding boundary tests live in the regression suite. Both original sets informed development. Independent held-out judgments remain pending.

The internal Fastify host can bind one public exercise passage to a Majlis session. The HTTP turn schema supplies no binding. Retrieval validates domain, mode, mentor, lesson and stage and applies the byte budget even on a direct selection. A stale stage binding yields no evidence. The host must provide a suitable public exercise for the active stage. No production exercise catalogue or learner workflow was added.

All eight verification commands exited 0. Tests increased from 69 to 71, lint and strict typecheck passed, and Next.js built 15 pages. The legacy/Fastify loopback mock benchmarks reported cold HTTP p95 of 86.229/69.971 ms and warm p95 of 8.696/9.155 ms. Local Node 24.16.0 produced an engine warning. Repeat on a supported Node release before release. The audit returned 24 drafts, eight candidate sources and zero approved entries. Scientific review, attribution/edition verification, rights clearance, independent benchmarking and runtime approval remain outstanding.
