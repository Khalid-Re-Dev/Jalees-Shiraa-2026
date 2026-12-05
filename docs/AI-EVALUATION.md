# AI-02 · Qwen provider qualification

## Verification status

| Check | Result | Scope |
| --- | --- | --- |
| Frozen offline installation, TypeScript, ESLint, unit/integration tests, production build | PASS | Windows, Node 24.22.3 and pnpm 10.34.9. All 33 baseline cases and six new Qwen cases passed. All 14 static generation steps completed. |
| Smoke harness | PASS with a fetch double | A real loopback Fastify server received the synthetic request. The Groq transport was replaced. One case verified the returned source and exact quotation. Another rejected an invalid draft. |
| Application-to-Groq smoke and educational review | NOT RUN | Requires a separate operator-run live probe and review of Arabic accuracy. See the PowerShell command in AI-ARCHITECTURE.md. |

The operator independently reported a successful direct Qwen request with HTTP 200, finish reason stop, 30 prompt tokens and 123 completion tokens (153 total), 312 ms of provider processing and 48.5 ms of queue time. The Arabic response contained linguistic and scientific inaccuracies. This external observation used a different prompt. It establishes neither application latency nor the accuracy of the budget estimator or the educational output.

## AI-02 synthetic benchmark

Each route used 20 fresh processes and 100 warm requests. Times are p95 milliseconds. The provider-wait column measures an in-process mock. Each of the 240 turns used one completion and the failed-generation rate was 0/240. No provider reported billable usage. Warm retrieval cache hits were 100/100 for each route.

| Transport | Cold HTTP | Warm HTTP | Cold mock wait | Warm mock wait |
| --- | ---: | ---: | ---: | ---: |
| legacy HTTP | 36.453 | 6.779 | 0.374 | 0.278 |
| Fastify | 91.103 | 10.276 | 0.979 | 0.349 |

## Historical AI-01B evaluation

## Internal foundation results

On Windows with Node 24.22.3 and pnpm 10.34.9, 33 tests passed including all 22 original tests. The 11 new cases exercise both Fastify routes, internal access, invalid client-controlled state, Arabic follow-ups, prompt injection, source scopes, verbatim quotations, original generated Arabic, premature disclosure, progressive help, stage transitions, ownership, independent byte/token limits, provider failure and shared quota exhaustion. A fetch double verifies the Groq HTTP envelope, usage, truncated output, upstream 429 and 5xx. CI uses deterministic local doubles only.

Both synthetic benchmarks use the same three fixtures, 20 fresh processes, 20 first requests and 100 warm requests. Each response is checked for the expected source. Elapsed values below are nearest-rank p95 in milliseconds. Cold HTTP starts after the server is listening. Process startup includes tokenizer initialization for Fastify.

| Synthetic route | Process start through first reply | Cold HTTP | Warm HTTP | Cold local pipeline | Warm local pipeline | Cold / warm cache hits |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Retained ARVP HTTP harness | 448.301 | 28.610 | 6.119 | 5.394 | 1.172 | 0/20 · 100/100 |
| Fastify general explanation | 3481.933 | 74.636 | 13.194 | 22.911 | 6.164 | 0/20 · 100/100 |

The benchmark used one mock completion per supported message. The Fastify warm provider-wait p95 was 0.411 ms. This measures an in-process function. Actual Groq latency, billed tokens, Arabic dialogue quality, rate limits for a specific account and agreement of estimated tokens with live provider usage remain unmeasured. The real verifier can reject answers the deterministic mock accepts. Fixtures cannot establish educational validity or effectiveness against arbitrary injection.

Run from the repository root:

~~~sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test
node scripts/bench-arvp.mjs
node scripts/bench-arvp.mjs --fastify
pnpm build
~~~

## Historical AI-01 evaluation

## Recorded local HTTP benchmark

Windows, Node 24.22.3, loopback HTTP, in-process mock provider, three synthetic Arabic excerpts. Run `node scripts/bench-arvp.mjs` from the repository root. The harness compiles once, launches 20 independent server processes and measures each first request and five subsequent requests. The warm workload repeats a query by design. Every response must contain the expected source. Values below are nearest-rank p95 milliseconds from one run.

| Measurement | First request (20) | Warm requests (100) |
| --- | ---: | ---: |
| Client end to end | 36.623 | 9.017 |
| Input validation and policy | 2.293 | 0.768 |
| Routing | 0.034 | 0.024 |
| Retrieval | 0.755 | 0.231 |
| Context assembly | 0.094 | 0.016 |
| Mock provider wait | 0.326 | 0.221 |
| Output validation | 0.182 | 0.055 |
| Pipeline total | 5.456 | 1.550 |
| Pipeline local | 5.131 | 1.379 |

Process spawn through first response had a separate p95 of 660.977 ms. The handler issued one mock call per message. Cache hits were 0/20 cold and 100/100 warm. Input budget units at p95 were 503 cold and 607 warm, and output units were 121 in both groups. Mock calls have no billable token count. Real provider token accounting uses returned usage fields. Missing usage reports must be recorded as unknown. With client request sizes and corpus size this small, these results do not establish production capacity or provider performance.

## Correctness and release gates

Run `pnpm test` for the existing educational regressions and the synthetic ARVP suite. Production QA also runs the HTTP benchmark on every push and pull request. CI uses synthetic text and makes zero external model calls.

| Gate | Acceptance | Evidence and remaining work |
| --- | --- | --- |
| Local processing | Cold and warm local p95 <150 ms | Passed in the synthetic run. Repeat with representative corpus size, concurrency and metadata distribution. |
| Standard path | One completion for typical valid, supported turns | One per benchmark request. Tests cover zero-call status, replay and unsupported queries, plus two-call deep review. |
| End-to-end latency | Warm p95 <5000 ms | Open. Measure a staging provider over the intended network, including failed and timed-out requests. Record model version, region, concurrency, sample size, cold startup, and hit/miss mix. |
| Retrieval relevance | All labeled fixture queries return expected top source, unavailable scopes return zero | Three of three positive cases pass (river, wind, synonym for word). Three exclusion/budget cases pass. Extend with diacritics, dialects, ambiguity and rare concepts on a held-out, curator-labeled corpus. Compare precision@1 and recall@k with the approved baseline. |
| Grounding and privacy | Zero unknown sources, altered quotations, forbidden transitions, unauthorized replies or cross-session replays | Automated negative cases cover malformed content, source mismatch, substitutions, failed review, ownership, concurrent updates, cancellation and stale identity. |
| Educational quality | Existing tests pass and blind educator review finds no regression against the Foundation baseline | Automated regressions pass. Human scoring of relevance, stage appropriateness, hint timing, and premature disclosure on realistic dialogues is pending. |
| Free-tier load | Enforce caps and report calls, usage and cache hits by path | Unit limits, rate limiting and cache replacement are tested. Assess actual provider usage and representative hit rates before setting live quota forecasts. |

For the baseline comparison, replay the same approved scenarios against both versions. Have reviewers score paired transcripts without version labels, adjudicate disagreements, and block release on any newly observed safety or grounding violation or lower educational pass rate. Record denominators and failures by route. Track actual provider timings and usage in a separate report from mock CI measurements.
