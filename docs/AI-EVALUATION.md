# AI-01 · Evaluation and release criteria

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
