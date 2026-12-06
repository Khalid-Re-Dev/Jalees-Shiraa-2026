# Production build verification

Verified locally on Windows from feat/standalone-nextjs at 01a5762. Use Node.js 24.22.3 and pnpm 10.34.9. The original dependency ranges resolved from npm, including Next.js 16.4.6, React 19.3.1 and Motion 14.14.0. The new lockfile records the resolved graph.

| Check | Result |
| --- | --- |
| Installation | Installed dependencies and generated pnpm-lock.yaml. A second install with --offline --frozen-lockfile succeeded. |
| pnpm typecheck | Passed with the existing strict TypeScript configuration. |
| pnpm lint | Passed with zero errors or warnings after fixing two synchronous state updates in the header. |
| pnpm test | 15 passed, 0 failed, 0 skipped. |
| pnpm build | Passed. Next.js reported 14/14 static generation steps and wrote out/, including the home page, the three mentor profile directories and 404.html. |
| Local Chrome | Served out/ over HTTP. Verified Arabic RTL, theme switching and persistence after reload, navigation to the majlis, all three character selections and the continuation notice at desktop and mobile widths with reduced motion enabled. |

The build is ready for static hosting. Render deployment and visual comparison against the original design remain unverified. The educational scope and placeholder routes are documented in PRODUCT.md.
## Historical import checks (before the branch was uploaded)
- Original motion, icons, education, learning, debate, features and both test files: identical bytes (8 files).
- Domain tests: 15/15 passed using Node 22.16.0 and global TypeScript 5.8.3; not the pinned dependency environment.
- Domain-only strict TypeScript check passed; all 25 TS/TSX source files parsed without syntax errors. These checks do not replace full Next.js typechecking.
- Restored WebP decodes as 1000 × 1000 RGBA; no Git LFS pointers in candidate.
- npm registry lookup failed with EAI_AGAIN. Dependency installation, full typecheck, lint, production build, visual comparison and deployment NOT RUN.
- GitHub main stayed at 621bebd244585d9e8397d7ce22863c62fc6510e5 with README.md only after 403 responses. Candidate not uploaded.

## Final visual, interaction and performance QA

Base commit 1e695a1. Compared both supplied landing references at 1349 × 4168 against full-page Chrome captures at a 1349 × 768 viewport. Section heights, header, footer, mentor grid and artwork placement align. Restored the masked parchment background behind the transparent hero and retained the original artwork. The delivered WebP weighs 211,958 bytes (original 760,128). Minor glyph rasterization and floating-note differences remain. The references only show the landing page.

Captured the landing and selection pages in both themes at widths 1349 and 390. Tested theme persistence, mobile navigation, direct refresh, keyboard selection and continuation notice. With normal motion, notes animate and cards lift 22px and scale to 1.04 on hover. With reduced motion, neither effect runs. The mobile landing page measured 391 CSS pixels of scroll width at 390. No page errors, console errors or failed asset responses were recorded in the final two-page checks. Fixed confirmed 404s from mismatched nested and flat RSC segment names in the Windows export.

Production checks on Node 24.22.3 and pnpm 10.34.9 passed (strict TypeScript, ESLint, 15/15 tests and 14/14 static generation steps). CI runs frozen installation and verifies the output on Ubuntu. A registry audit returned zero advisories across 434 dependency entries. Reviewed the tracked file inventory and scanned locally available history for common credential signatures. No matching secrets or student data files were identified.

Lighthouse 13.7.0, one simulated cold navigation per device on the landing page, Chrome over local HTTP without transfer compression. Mobile performance 45, LCP 4.854 s, CLS 0.0034. Desktop performance 68, LCP 1.106 s, CLS 0.2757. Mobile blocking time was 2170 ms. The desktop report attributed the largest layout shift to font loading. Performance acceptance remains open. Production field metrics and a deployed Render build are pending.

Render Static Site uses the repository root, .node-version (24.22.3), pnpm 10.34.9, build command `pnpm install --frozen-lockfile && pnpm build` and publish directory `out`. Preserve directory routes with no SPA fallback.

## Phase 04 performance verification

Baseline tree efe21d1, static export served locally by Python without transfer compression. Three fresh Chrome sessions per profile and revision, Lighthouse simulated throttling. Each column is an independent median. Historical one-run desktop CLS (0.2757) did not reproduce consistently.

| Build | Profile | Score | LCP (s) | CLS | TBT (ms) |
| --- | --- | ---: | ---: | ---: | ---: |
| before | mobile | 62 | 3.340 | 0.0034 | 1702 |
| final | mobile | 59 | 4.793 | 0.0000 | 1083 |
| before | desktop | 85 | 1.007 | 0.0030 | 296 |
| final | desktop | 97 | 1.006 | 0.0000 | 115 |

The historical mobile LCP element was the hero. Its observed render delay (1053 ms) exceeded resource transfer (51 ms). The responsive 720px candidate transfers 118 KB on the simulated phone versus 212 KB. The desktop default retains the existing 1000px asset. Local Arabic font preloads and fallback ascent/descent overrides preserve the Fontsource typeface. Routing prefetch had fetched a 143 KB chunk on landing before navigation. Disabling speculative links and separating the interactive header from the static footer removed that request from the cold-load waterfall. React/Next runtime evaluation, layout and long tasks remain on the main thread. Trace attribution does not cleanly separate hydration from other framework work. The selection page retains its Motion spring behavior.

Production verification: pinned Node 24.22.3 and pnpm 10.34.9, frozen offline install, typecheck, lint, 15 tests, and all 14 static generation steps passed. Chrome verified RTL, theme persistence, keyboard selection, mobile navigation, and normal/reduced motion. The rotated sample card caused the landing page to exceed the mobile viewport; clipping its section reduced the measured scroll width from 391 to 390 at a 390px viewport in both themes. No console errors or failed HTTP assets in the two-page checks at 390 and 1349. All four character selection screenshots matched the reference captures. Landing height stayed at 4168/6983px, with mean absolute per-channel differences below 0.2/255 across the overlapping screenshot area.

The mobile blocking-time target remains open. Profile the framework work on a dedicated runner before changing navigation behavior or approved animations. Deployment and live performance require independent verification.

## AI-01 adaptive retrieval and validation

Added the isolated server module, offline index compiler, synthetic HTTP benchmark and CI checks. See AI-ARCHITECTURE.md and AI-EVALUATION.md for integration and release gates. Verified 22 tests, lint, strict typecheck, 14 static generation steps and headless Chrome landing/selection smoke checks on the local export. The service has no live deployment. Provider latency, approved-corpus retrieval quality and educator review remain open.

## AI-01B internal Fastify foundation

The typed ARVP modules retain their original entry points. Two internal routes add grounded Arabic generation and application-owned guidance using the same retrieval, replay, cancellation, metrics and quotas. See AI-ARCHITECTURE.md, AI-POLICIES.md, AI-KNOWLEDGE.md and AI-EVALUATION.md. No public endpoint or approved curriculum was added.

Local checks on Node 24.22.3 passed strict type checking, lint, 33 tests, both synthetic benchmarks, all 14 static build steps and Chrome desktop/mobile RTL navigation, theme and mentor-selection checks. The browser check used the actual loaded font family from the static export. Real-provider benchmarks, tokenizer usage calibration, educator review and rights-cleared knowledge remain open. Live access is disabled by default.

## AI-02 · Account-supported Qwen adapter

The internal Groq adapter selects qwen/qwen3.8-27b with JSON object output, hidden reasoning, reasoning effort none, temperature 0.2 by default and a 512-token ceiling. The mock remains the default. Live startup requires explicit adult synthetic-test access and synthetic-only indexed knowledge. The local smoke command uses an existing environment credential, fixed synthetic material and an ephemeral loopback server.

PASS locally: typecheck, lint, 39 tests, loopback smoke with mock transport, both synthetic benchmarks, production build and static export checks. See AI-EVALUATION.md for measured latency, failures and the separate operator-reported direct request. NOT RUN: live application smoke, provider token calibration and educational quality review. Render and main are outside this release.

## UX-02 assistant preview

Added isolated /assistant route, synthetic local transport, reducer tests, responsive layout and event-driven mascot integration. No live credentials, storage, public API, policy activation, landing changes or deployment. See UX-02-ASSISTANT.md for review gates. CI and browser verification are separate from implementation.

## AI-03A — Internal policy runtime

Introduced a bounded versioned policy subset for internal synthetic generation, selected per mode and mentor. Retained current scopes, existing output checks and two-call budget. Added offline regression tests and draft compiler gate. Full policy draft and real knowledge remain unapproved. CI and fresh live verification pending; see AI-03-RUNTIME-POLICY.md.

## AI-03B — synthetic domain routing

Added a bounded server-side general domain router, seven authored synthetic QA excerpts and routing tests. Majlis remains fixed to its existing authorized scope. Real sources and wider safety classification remain pending; no public deployment or UI change. See AI-03B-CONTEXT.md.

AI-03B initial CI failed on attached Arabic preposition retrieval. Corrected lexical normalization, bumped the internal prompt policy version and added a fixed seven-case live smoke harness plus offline regression tests. Fresh CI and live evaluation are required before approval.

AI-03B live pilot on ee3bc03: user reported 54/54 offline checks and 4/7 live validated replies. Three 502 responses after one model call require diagnosis. Added bounded rejection metrics and explicit format instructions without relaxing checks. Re-run CI and live suite before UX-03 approval.

AI-03C initial CI on 0d7eddf failed typecheck due to structural narrowing of SyntaxError before Failure in diagnostic selection. Reordered the classification; unchanged validation, provider bounds and HTTP response contract. Fresh CI and local live suite required.

## UX-03 — local assistant transport

User reported 57/57 tests and 7/7 validated live synthetic domains on e415d50. Added a separate loopback-only local host with restricted synthetic prompt allowlist, per-launch browser access, shared ARVP pipeline and UI transport. Static preview remains offline, no public credentials or deployment. Fresh CI and actual local browser/live checks pending.

UX-03 initial CI failed strict TypeScript on the unknown error type in the local gateway. Added explicit statusCode narrowing without exposing raw errors; new CI and browser verification required.

## AI-04A — knowledge curation foundation

Added candidate source registry (8), ten unapproved topic cards, review manifest, digest-bound offline curation validation and four regression tests. No actual approved corpus or live activation. Browser checklist completed by user on UX-03; new CI pending. See AI-04-KNOWLEDGE-CURATION.md.

## AI-04B — authored pilot drafts

Baseline 6e81767 CI passed; user reported 65/65 and successful knowledge audit. Replaced ten cards and added fourteen educational drafts (21 general and three mentor exercises), reference-review notes and 24 separate proposed evaluation rubrics. No approved content or live corpus activation; no runtime/UI changes. Fresh CI pending. See AI-04B-CONTENT-DRAFTS.md.

## AI-04C — offline draft retrieval baseline

AI-04B passed 66 tests and CI. Added shared retrieval math with a separate in-memory editorial search, 21 paraphrase challenges, five controls, 15 mentor isolation checks and an offline report. No approval flags, live host or corpus changed. New CI pending. Human review, attribution/rights and independent held-out evaluation remain open.

Measured 2a7ebe2 CI baseline: 28/42 general routing, 24/42 top-1, 26/42 expected-entry inclusion; correct-domain oracle 36/42 top-1 and 39/42 inclusion. Five controls and 15 isolation checks passed, no scope/budget violations. Added lexical cue families and regression test; remeasure before acceptance.

## AI-04C.2 — local review pending

At baseline 6a8bdde, combined Arabic retrieval top-1 was 35/42. Scoped expansion and definition ranking brought it to 38/42, with routing 41/42, inclusion 38/42 and paraphrases 21/21. Host-bound Majlis openings reached 3/3 offline. Original development top-1 is 17/21. All 71 tests, typecheck, lint, audit, evaluation, both mock benchmarks and production build passed locally. Audit remains release-blocked at zero approvals. See the [retrieval review](AI-04C-RETRIEVAL-REVIEW.md) for remaining misses and independent review gates.

## AI-04D — dynamic local mock and educator review

Explicit dynamic mock mode accepts novel synthetic questions through the authenticated loopback assistant. Restricted live mode retains its allowlist. On supported Node 24.22.3 all 74 tests, both mock benchmarks and the production build passed. Development routing/top-1/inclusion remain 41/42, 38/42 and 38/42. The [implementation report](AI-04D.md) records the frozen evaluation files, browser checks and outstanding release gates. The [educator packet](AI-04D-EDUCATOR-REVIEW.md) covers all 24 unapproved drafts.

## AI-05A — guided Majlis and origin correction

A loopback-only synthetic Majlis now has eight named educational stages with optional scaffolding, three host-selected mentor exercises and an event-based session summary. The four-stage prototype remains separate. All 24 authored draft records distinguish Jalees origin from supporting books; no draft was approved. See the [engine and migration notes](AI-05A-MAJLIS-ENGINE.md) and the updated [educator packet](AI-04D-EDUCATOR-REVIEW.md).

## AI-05B — local integration checkpoint

The local Majlis now integrates mentor and level selection, guided evidence-based conversation, a session transcript, reflection and an event-based summary. The pedagogical development diagnostic improved from 28/36 to 35/36. All 80 tests, strict typecheck, lint, audit, retrieval evaluation, two loopback benchmarks and production build passed on Node 24.22.3. Browser checks completed all three mentor sessions at two widths. All 24 real entries remain drafts. See the [integration report](AI-05B-INTEGRATED-EXPERIENCE.md) for limitations, release gates and the proposed commit plan.

## Integrated engineering baseline — pending operator review

The [checkpoint](INTEGRATION-CHECKPOINT.md) verifies the four phase boundaries and adds two integration corrections: fixed synthetic message enforcement in the environment-launched internal gateway and epoch rotation on guided reset. All 81 tests, quality checks and production build passed locally. The static export remains public-facing; the dynamic assistant and educational Majlis remain private QA modes. The [AI-06 identity and persistence proposal](AI-06-PERSISTENCE-PLAN.md) awaits approval. Scientific review and production release remain pending.

## STG-01A — staging architecture and configuration

2026-12-05: verified development HEAD, draft PR #3, successful Actions 47536298677 and unchanged public Static Site settings via connectors. Started isolated staging branch. See STG-01-PROTECTED-STAGING.md. Added dedicated fail-closed configuration parser and tests; not wired to a listener. Full regression and deployment pending. No service created or changed; no live provider, database or knowledge promotion.


## STG-01B — protected runtime candidate

STG-01A CI 47542055261 verify job completed successfully. Added dedicated staging runtime, scoped guided state and browser transport behind exact configured origin, plus synthetic injection tests. No deployment. STG-01B regression, export audit and browser acceptance pending; see STG-01-PROTECTED-STAGING.md.

STG-01B candidate commit fad432c8e42c296f9423a6508f30bf0b0c133aa0: CI run 47542867463 completed successfully, logs verified 87 tests passed, zero failed/skipped/cancelled; typecheck, lint, evaluation, both benchmarks and static build passed. Follow-up review: exempt authorized logout from API quotas, reauthorize completed turns before delivery, disclose staging load failures in Majlis, add regression coverage. Follow-up CI and real browser/export acceptance remain pending; no deployment.


## STG-01 — pre-deployment verification

CI 47543058116 passed with 88/88 tests. Operator approved Render Free only and no incremental cost. Added branch-scoped Staging QA workflow and actual export/browser verification script; temporary pinned browser tool installed outside application dependencies. Browser/CI results pending. No Render changes until preflight passes and workspace billing safeguards are confirmed.


## AI-06A — identity and persistence kickoff (development only)

STG preflight CI 47545692227 and 47545692241 succeeded at 89236538b859d43684071fb594a4339fc946fdbf; Render staging live on Free. Operator observed assistant and guided observation-to-analysis transition. STG operational closure remains open (credential rotation, Auto Deploy Off, /healthz, real HTTPS acceptance and billing safeguards). On isolated feat/ai-06-identity-persistence branch, recorded synthetic reproductions of evidence-input and evaluation usability gaps; prepared candidate owner-scoped session metadata migration and pgTAP checks, no runtime change. See AI-06A-KICKOFF.md. Database and tests NOT applied/run; Supabase connection and disposable environment required. No live AI, no approved knowledge changes or production release.


## AI-06A — remote database verification

2026-12-05: operator authorized isolated Supabase development project at $0/month only. Official project cost quote was 0; created `jalees-shiraa-2026-dev` (us-west-1, PostgreSQL 17.12, ACTIVE_HEALTHY). Applied exact repository migration `20261205000100_ai06_session_metadata.sql`; remote migration version is `20261205190449` (`ai06_session_metadata`). Reconcile migration history/version before using CLI db push; do not reapply the same DDL. Executed checked-in pgTAP script (SQL response exposed only last assertion); independently ran equivalent ten transactional checks with aggregated results: 10/10 passed. Verified zero users and zero sessions after rollback and RLS enabled. Security advisor returned no lints. Performance advisor raised auth_rls_initplan; actual stored policy already wraps auth calls in scalar SELECTs, and EXPLAIN as authenticated confirmed two InitPlans and owner bitmap index scan. Retain warning for review, no unnecessary policy change. No live Auth/JWT end-to-end verification, persistence adapter, real users, application runtime changes, Render redeploy, Groq or knowledge promotion. AI-06B next: isolated server-side identity validation and tests; STG operational closure still pending.


## AI-06B — identity candidate (development only)

2026-12-05: implemented optional server-side Supabase identity adapter and account gate while preserving original operator access and mock-only scope. 96/96 tests passed at 17d4cb52 (CI 47558689366); Production QA 47558787386 and Protected Staging QA 47558787313 passed at 241c678d, including six mentor journeys with the existing secret-only mode. Added manual live Auth smoke script; not run. Actual Auth user creation/sign-in unavailable through current connector and container cannot resolve external hosts. No real users, persistence writes, migration changes, production/staging deploy or paid resources. One existing lint warning and prior RLS performance advisory remain; external session revocation and real JWT acceptance remain open. See docs/AI-06B-IDENTITY.md before advancing to persistent writes. Do not remove operator gate or deploy without acceptance.


## AI-06B — live Auth smoke confirmed

2026-12-05: operator ran the interactive Windows launcher at the AI-06B candidate checkpoint ccab44d121b844640836e6d3fb9779ebabc645c5. Initial run supplied mismatched expected account identifiers; corrected run reported LIVE_AUTH_VERIFICATION_PASS and LIVE_AUTH_LOGOUT_REQUESTS_PASS. This is operator-provided terminal evidence, not an assistant-run test. Independently queried the isolated Supabase project: ACTIVE_HEALTHY, two confirmed synthetic accounts with recorded sign-ins, zero learning sessions. Production QA 47559347928 and Protected Staging QA 47559347927 completed successfully. Basic live identity smoke accepted; immediate external revocation, real expiry and account-mode browser integration remain open. Before persistent writes, validate auth session ownership and revocation, reconcile migration history, preserve operator gate and resolve STG operational closure. No credentials, tokens or account identifiers recorded. No runtime, DB schema or deployment changes in this checkpoint.


## AI-06C1 — Auth session guard and checkpoint foundation

2026-12-05: applied isolated migration 20261205195005_ai06_checkpoint_guard; initial migration filename now matches remote 20261205190449. Added owner-scoped checkpoint metadata and private open/save/reset, current Auth session RPC and stricter RLS, removed direct service_role writes. Identity adapter verifies live session before and after turn processing; no deployed runtime changes. Manual SQL suite 23/23 actual DB checks passed; prior pgTAP suite adapted (last assertion visible, not full aggregate). CI 47562075053 at f811fcd 98/98 and Protected Staging QA 47562075083 passed. Updated live smoke requires post-logout denial. Security advisory: leaked password protection disabled (Pro feature), new expiry index unused (empty data). No raw learner text, actual persistence transport, full engine restore, lease/receipts, real expiry, account-mode browser acceptance, retention/deletion or release yet. No new paid resources, no secrets, Groq, Codex or deployment changes. See AI-06C-CHECKPOINTS.md for remaining gates.


## AI-06C1 — updated live Auth smoke acceptance

2026-12-05: operator supplied terminal evidence of LIVE_AUTH_VERIFICATION_PASS, LIVE_AUTH_LOGOUT_REQUESTS_PASS and LIVE_AUTH_REVOKED_SESSION_DENIAL_PASS after updating the QA clone. Independently verified two confirmed synthetic accounts with recorded sign-ins, zero remaining auth.sessions rows and zero learning checkpoints in isolated Supabase. Both CI runs at ccdba27d completed successfully (Production QA 47562414961; Protected Staging QA 47562415010). Updated live smoke acceptance recorded; real expired JWT, external revocation races and account-mode browser acceptance are not yet verified. Next AI-06C2: restricted repository transport, validated engine checkpoint restore, atomic revision/epoch/lease/receipt protocol, retention/deletion and concurrent integration tests. No database schema, runtime or deployment changes in this checkpoint. Preserve no raw learner content, Mock only, Free and existing STG operational closure gates.


## AI-06C2 — persistent runtime candidate

2026-12-05: applied isolated migration 20261205201127_ai06_runtime_checkpoint_protocol, private leases/receipts, restricted executor NOLOGIN; 26/26 actual SQL checks passed. Temporary SET grant rolled back. Two separate connections produced one reservation and one conflict, nonoverlapping timestamps; actual concurrency stress still open. Cleaned all test rows, 2 existing synthetic users, zero checkpoints/leases/receipts. General and guided gateway integrate optional repository; simulated save failure, retry, isolation, relogin list and deletion passed. Added pinned postgres 4.2.0 server transport, strict TLS/role checks, default off. Production QA 47565103179 at 75551d12 100/100 and Protected Staging QA 47565103180 passed; no actual restricted driver login/browser integration. Manual live checkpoint smoke prepared, not executed. Progress-only archive, not exact conversation/evaluator restoration; explicit expiry sweep, no global cleanup. No production/Render changes, no Groq/Codex, no paid resources or credentials stored. See docs/AI-06C2-RUNTIME.md for evidence, limits and acceptance. Do not enable or publish before remaining gates.

## AI-06C2 live acceptance and AI-06D kickoff
2026-12-06 (operator local date): operator reported all four live smoke PASS markers at 2a20466. Three CI groups passed; independently verified clean database and unchanged live Render deploys. Executor returned to NOLOGIN (password unchanged). AI-06D first actual PostgreSQL actor boundary suite passed 9/9 in rollback-only transaction. Synthetic deadline test is not actual JWT expiry. See [AI-06D security QA](AI-06D-SECURITY-QA.md). Remaining release gates include browser/account integration, overlapping races, retention/restore UX and STG operational closure. No runtime/migration changes, public deploy or paid resources.

## AI-06D — runtime and lock-contention candidate
Prior closure commit 880b1c6 passed all three CI workflows (47576878088, 47576878102, 47576878113). Added bounded reconciliation of ambiguous commit acknowledgement using exact receipt and projection, held guided busy guard through delivery, clarified persistent test privacy wording, added regression tests and disposable PostgreSQL full-migration lock contention QA. New CI pending; no cloud migration, deployment or new dependencies. See AI-06D-SECURITY-QA.md.

AI-06D.2 commit 0493f1e: Production QA 47577919170 102/102, strict typecheck/lint (one existing warning)/evaluation/benchmarks/build passed; Protected Staging QA 47577919186 passed existing browser QA; Checkpoint PostgreSQL Wire QA 47577919200 verified all three wire/overlap/revocation-race markers on disposable PG17. Actual simultaneous locks proved locally, not live Auth/browser. No Supabase or Render mutations in this checkpoint. Remaining: account browser integration, signed JWT expiry, unresolved open/ack retry and restore UX, STG operational closure. See AI-06D-SECURITY-QA.md.

## AI-06D.3 — account browser candidate
Baseline 9e118da all CI groups succeeded. Added independent account-browser job to Protected Staging QA (actual Chromium/export/PG17, actual migrations and identity adapter with a local signed-token Auth fixture). Covers two browser contexts, persistence and isolation, relogin/delete, external revocation and expiry. No cloud operations, dependencies or runtime changes. CI pending; not equivalent to actual Supabase account browser or Render acceptance. See AI-06D-SECURITY-QA.md.

## AI-06D.4 — retention and archive candidate
AI-06D.3 commit 03a23c2 passed all three CI workflows and four account browser markers (local signed Auth fixture, real Chromium and PostgreSQL). Added capability-gated progress-only archive panel in protected assistant, confirmed delete and owner expiry sweep, precise retention wording, browser/PG regression. No automatic global deletion, backups erasure, raw dialogue restore, live AI or cloud deployment. CI pending. See AI-06D-SECURITY-QA.md.

AI-06D.4 runtime checkpoint 91119a4: 102/102 tests; Production QA 47579259863, PostgreSQL QA 47579259909 and Protected Staging QA 47579259908 passed; five account-browser markers including retention verified. Actual isolated cloud SQL retention suite 9/9 passed rollback-only, exact SQL in 0df6a15, independent clean database and executor NOLOGIN verified. Archive snapshot and owner cleanup only; no raw transcript, global scheduled deletion or backup erasure guarantee. Cloud Auth browser, unresolved open retries, retention/restore review and STG operational gates remain before AI-06E. No deployments or paid resources. See AI-06D-SECURITY-QA.md.

## AI-06D — final lifecycle candidate
Prior 3aceb33 CI 3/3 passed. Added fail-closed open acknowledgement quarantine and explicit reset/relogin recovery, general and guided UI notices and fault injection. No exactly-once guarantee across new scopes, no cloud migration. CI pending. STG operational preflight remains separate.

## AI-06D final lifecycle verification
Runtime d26c70c CI passed 3/3, 102/102 tests, account browser five markers. Unknown creation acknowledgement guarded in live scope only. Cloud data clean, executor NOLOGIN and Free verified; Render both deployments unchanged. Staging auto deploy still enabled and HTTP health path empty; settings not patchable through available connector. Backup/restore and spend guard review, secret rotation and real cloud browser acceptance remain. See [AI-06E release preflight](AI-06E-RELEASE-PREFLIGHT.md). No paid resources or deployment.

## Operational follow-up — 2026-12-06 local date
Operator reported all three dashboard tasks completed. Independently verified staging autoDeploy=no, trigger=off, healthCheckPath=/healthz, Free, one instance, old branch and live deployment unchanged. Billing safeguards review is operator-reported only; connector cannot inspect workspace spend limits. Baseline 2838db7 CI passed all three groups (47579936519, 47579936490, 47579936504). Supabase Free, 2 synthetic accounts, 0 auth sessions/checkpoints/leases/receipts, executor NOLOGIN. Saved four identity settings (mode, isolated URL, active modern publishable key, two allowlisted subjects) to staging only with deploy=false and merge; verified names present and previous names retained, no new deployment. Values are pending next deploy, not active. Do not deploy old branch or switch branch until remaining private settings and rotation are ready. Still need private restricted DB URL, stable HMAC, CA PEM, checkpoint mode, rotated operator secret, review backup/restore limitations for synthetic data and explicit deployment approval. No credentials in GitHub, no changes to public site, no role enablement. Actual HTTPS/account acceptance pending.

## Secure configuration and release ref — 2026-12-06 local date
Operator reported private rotation of restricted executor password after accidental disclosure, regeneration of HMAC and access secret, import of all five runtime values and Save only. Independent name-only audit: all 15 expected environment keys present, no unexpected keys; values cannot be read or validated by the connector. Prior exposed credentials must not be reused. Old live deployment may still have old operator secret until a new successful deploy. Database: 2 synthetic users, zero auth sessions/checkpoints/leases/receipts/executor connections, executor NOLOGIN. Candidate ed95b892c44efcf96c3d8836c01ebd5744202bfe passed Production QA 47580406345, Wire QA 47580406414, Protected Staging QA 47580406291. Chose to fast-forward existing dedicated Render-linked staging ref feat/stg-01-protected-staging from 89236538b859d43684071fb594a4339fc946fdbf to ed95b892c44efcf96c3d8836c01ebd5744202bfe instead of asking operator to edit service branch; verified 57 commits ahead, zero behind, exact merge base and autoDeploy off, conditional ref update without force. Read-back confirmed ref and unchanged live deployment dep-dca599brjlhs738ro2fg. Public deploy remains dep-dca2u80jo6nc73a19fng. No deploy or role activation. Next: explicit authorization for one Free protected deploy, confirm billing safeguards (operator-reported only), recheck pinned branch and current config, enable restricted LOGIN immediately before deploy; verify actual startup/health/account acceptance and cleanup. New staging-ref CI and this documentation-only follow-up are not yet verified.
Important rollback correction: Render rollback can restore old per-service environment variables (https://render.com/docs/rollbacks). Do not roll back directly to a deployment containing an exposed operator secret. Use a fresh deploy of known previous commit with rotated secret and compatible saved settings, or suspend staging on security failure if safe recovery is not immediately available; no changes to public service. Actual hosted backup/restore and automatic global expiry cleanup remain pre-real-data gates. Synthetic data only.

## AI-06E.3 — deployed and startup verified, 2026-12-06 local date
Operator explicitly authorized one Free staging deployment without production changes or extra costs. Preflight: Render staging Free/one instance/auto deploy off/health path /healthz; 15 expected environment names; branch feat/stg-01-protected-staging pinned to ed95b892c44efcf96c3d8836c01ebd5744202bfe; original three CI groups and staging-ref Production QA 47582258280 / Protected Staging QA 47582258273 succeeded. Supabase Free; two synthetic users; zero auth sessions, checkpoints, leases, receipts and executor connections before deployment; function EXECUTE permitted, direct table privileges absent. Billing safeguards operator-reported, not independently visible. Activated executor LOGIN, verified no superuser/BYPASSRLS/CREATEROLE/CREATEDB. Triggered exactly one manual API deploy dep-dca9r8t9el5s738m4fv0, started 2026-12-05 23:26:27 UTC, finished 23:27:25 UTC, status live, exact approved commit. Render log confirms Build successful, JALEES protected synthetic staging ready and Your service is live. Actual database after startup: executor LOGIN, one executor connection, runtime EXECUTE true, direct table access false, two synthetic users, zero auth sessions/checkpoints/leases/receipts. Retain executor LOGIN while this deployment relies on it. Public static deploy dep-dca2u80jo6nc73a19fng at 972427734b30c7f3135093a47ac3fd80a75838f6 unchanged; no branch/main/public modifications in this step. No new services, paid upgrade, Codex or Groq. Environment values not readable, account/persistence mode inferred from prepared configuration and successful startup plus DB connection, not independently read. External direct HTTP probes unavailable (web fetch inaccessible and runner DNS failure); platform live/health checks are not independent HTTPS authorization tests. No actual cloud account browser login performed. Do not mark AI-06E.4 passed until operator acceptance and independent follow-up checks. Documentation only, no new deploy.

Next — AI-06E.4: operator privately uses newly rotated access code and two existing synthetic credentials in independent browser profiles. Confirm /healthz, anonymous redirect/denial, account login, general and guided turns and progress archive, logout/relogin, account isolation, deletion and logout both. Agent verifies aggregate DB/role/deploy state and sanitized logs after operator reports results. Real Supabase-issued JWT expiry and external revocation, backup/restore policy and global deletion remain distinct gates; no real learner data. Never send secrets or unredacted terminal logs. See AI-06E-LIVE-ACCEPTANCE.md.

## Live HTTPS acceptance — independently verified
At c7f8b03559f091ba81d79b7f4c541fa91e8cb4d1, Live Staging Anonymous QA 47582958428 succeeded. Job 145871398545 log confirms LIVE_HTTPS_ANONYMOUS_GATE_PASS and LIVE_PUBLIC_SITE_HTTP_PASS. GitHub-hosted runner used real TLS verification and fixed origins, no credentials: /healthz 200 with ok=true; protected assistant HTML redirect; login form account and adult fields; cache/CSP/frame/noindex/nosniff headers; anonymous status/majlis/progress/private HTML denied; invalid opaque cookie denied; foreign-origin POST denied; public landing HTTP 200. This is real external HTTP acceptance, not browser rendering. No actual authenticated live account calls performed by the agent. Cloud read-only inspection: deployed ed95b89 still live, public unchanged, 2 synthetic accounts, 0 auth sessions/checkpoints/leases/receipts, executor LOGIN with EXECUTE and no direct table access; aggregate Supabase log window since 2026-12-05 23:26:27 UTC showed 0 password-authentication-failure matches (2 postgres and 5 supavisor entries at observation; not exhaustive proof of no incidents). Existing documentation baseline 9775aa2 CI 3/3 passed. New candidate workflow status at recording: Protected Staging QA 47582958336 success; Live Staging Anonymous QA 47582958428 success; Checkpoint PostgreSQL Wire QA 47582958337 success; Production QA 47582958331 success. No cloud mutations or deploys.
Private operator follow-up: run scripts/verify-staging-live.ps1 on the existing QA clone (after pulling this branch); prompts only new staging code, account A password and account B password, masked, no clipboard or DB/admin settings, temporary process environment restored. Report fixed PASS markers or fixed phase/code only. API checks are not browser rendering or elapsed hosted JWT expiry; browser smoke, independently verified cleanup and external revocation/expiry remain open. Do not run with existing archive records. No automatic retries after failure; logout best effort and check DB state before another run.

## Operator login/network diagnostic follow-up
Operator reported browser generic rejected response and local script PHASE=HEALTH CODE=CHECK_OR_NETWORK_FAILURE. The latter occurs before sending account credentials. Read-only cloud inspection: deployed ed95b89 still live; both synthetic accounts confirmed/not banned, last sign-ins precede deploy, zero sessions; no token/invalid-credential events in the available post-deploy Supabase log slice, no Render request logs available. This suggests but does not prove pre-Auth rejection. Input mask in operator report appears shorter than the required 64-character code; not proof of wrong credential. No credential rotations, database changes or deploy performed. Updated local smoke to run anonymous HTTPS preflight before any private prompts, use Windows system CA plus Node bundled trust (never disable TLS validation), emit fixed allowlisted DNS/TLS/timeout/HTTP/check categories, validate exact 64 lowercase hex access code locally, and split login A/B phases. Actual Windows retry and browser login remain pending. CI verification of this diagnostic change pending.

## Live account access and nonempty archive — 2026-12-06 local date
Operator reported successful protected browser login and general mock assistant turns (screenshots at staging /assistant/). Updated Windows smoke passed LIVE_HTTPS_ANONYMOUS_GATE_PASS and LIVE_PUBLIC_SITE_HTTP_PASS; reached PHASE=EMPTY_START CODE=CHECK_FAILED only after both account logins and initial per-account status/cookie checks. Independent cloud read-only check confirms both accounts signed in at 2026-12-05 23:44:52/54 UTC; A has one unexpired general checkpoint at revision 4, B has no checkpoint, one remaining A Auth session (consistent with browser), zero pending turn leases and four receipts. Nonempty A archive explains the deliberate clean-start guard; this is not a database or login failure. No deletion performed; operator can detach and confirm deletion of own synthetic test record using archive UI, log out and rerun unchanged smoke. If keeping that record, use a baseline-preserving test instead of deleting. No new deploy, no cloud mutation. Diagnostic commit 444c8de all four CI groups passed: Production QA 47583692530, PostgreSQL Wire 47583692551, Protected Staging 47583692518 and live HTTPS 47583692459. Deployed ed95b89 remains live. Authenticated browser and persistence partial acceptance supported; cross-owner attempts, guided turns, relogin/delete completion and independent cleanup still pending, as are live expiry/revocation and real-data gates. No exact cause of earlier generic login rejection established; now resolved in operator use. Mock only.

## Live account API acceptance — verified operator result (2026-12-06)
Operator explicitly approved removal of the single preexisting synthetic A general checkpoint (revision 4, four receipts). Exact owner/id/epoch/revision-scoped deletion with zero leases and four expected receipts removed one row and cascading receipts; independent verification showed 2 users, 0 checkpoints/receipts/leases. No account or Auth-session deletion. Operator then ran the updated private Windows launcher and reported all five PASS markers: LIVE_HTTPS_ANONYMOUS_GATE_PASS, LIVE_PUBLIC_SITE_HTTP_PASS, LIVE_ACCOUNT_COOKIE_ISOLATION_TURNS_PASS, LIVE_ACCOUNT_RELOGIN_PROGRESS_PASS, LIVE_ACCOUNT_DELETE_LOGOUT_PASS. The actual deployed service was exercised through HTTPS, including secure cookies, A/B login, general turn and replay, guided turns through analysis, cross-owner deletion denial, detached archive after relogin, deletion and logout. Independent read-only Supabase check after report: 2 original synthetic accounts, zero checkpoints/receipts/leases, last sign-in A 2026-12-06 04:20:46 UTC and B 04:20:48 UTC; one A Auth session remains from 2026-12-05 23:42:15 UTC, predating this test, not deleted or assumed active. Executor LOGIN retained for live service. Render staging deploy dep-dca9r8t9el5s738m4fv0 at ed95b89 remains live, public dep-dca2u80jo6nc73a19fng unchanged. Previous documentation head 037d807 CI 3/3 passed. No new deployment, paid resource or provider. Accept live account API scope; not a blanket production release. Remaining: full browser journey through guided stages and responsive/accessibility/error UX acceptance, independently tested hosted external revocation and elapsed signed JWT expiry (local fixture and SQL already tested), global retention/backup restore policy before real student data. Browser assistant login and replies previously observed in operator screenshots, not complete guided browser acceptance. Generic login rejection UX remains a known issue; no definitive root cause established for earlier intermittent rejection. Next recommended bounded browser acceptance and targeted auth lifecycle closure; do not repeat completed smoke unnecessarily. Knowledge engineering may proceed on a separate nondeployment branch once the remaining risk disposition is recorded; no live AI or unapproved citations.

## AI-07A.1 — isolated editorial kickoff
Hosted Al-Jahiz foundation completion independently verified (completed/reflection, 15 revision, 11 attempts, 2 hints). Existing synthetic progress retained. Baseline ae976e5 all three CI groups passed. Added three offline draft mentor rubrics and six observed UX review cases, structural tests and branch-only editorial QA. 24 existing draft entries, eight candidate references, zero approved. Source review and educational signoff pending; no new runtime or deployment. See AI-07A-KNOWLEDGE-PLAN.md. CI pending.

## AI-07A.2 — source research
AI-07A.1 0f36f6e passed Editorial QA 47609769688 and Production QA 47609769643. Research report covers all eight candidate records: three directly inspected texts and five locators, one publisher bibliography, four search-only candidates; two publisher public-domain statements recorded. No candidate promotion, historical quote ingestion or runtime change. Original inaccessible sources and edition/rights review gaps recorded explicitly. See docs/AI-07A-SOURCE-RESEARCH.md and knowledge/evaluation/source-research.json. New regression and CI pending; human approval remains required.

## AI-07A.3 — Jurjani editorial curriculum candidate
Prior source-research CI 381816d passed 2/2. Six draft units (nazm, word order, ellipsis, simile, metaphor, kinaya), 12 two-level original exercises, evidence and alternative interpretations, partial answers, misconceptions, hints and transfer. Two units link directly inspected research locators; four search leads unresolved. Offline-only, no runtime corpus additions, 24 original drafts and zero approved unchanged. Structural test added. See docs/AI-07A-JURJANI-CURRICULUM.md. CI pending. No deploy or AI provider.

## Correction — AI-07A.3.1
Candidate 653ab89 failed both Production QA 47610453438 and Editorial QA 47610453440: foundation nazm exercise had one misconception while the regression requires at least two. Added a distinct misconception about unjustified change of the light source when the room is fronted. All 12 exercise arrays checked for nonempty unique entries, literal evidence and minimum counts before committing. No relaxation of tests or promotion of drafts. New CI pending.

## AI-07A.3.2 — Jahiz editorial curriculum
Previous Jurjani candidate 653ab89 failed both workflows on one missing misconception. Corrected without changing test criteria in c3b0905; Production QA 47610624327 and Editorial QA 47610624348 both passed. Added five offline Jahiz units with ten two-level original exercises, twenty acceptable answer alternatives, twenty progressive hints, partial responses, twenty misconceptions, literal evidence and transfer tasks. Reopened the digital Bab al-Bayan at https://www.safahat.org/books/71716470/1/ and inspected the opening definition, communicative clarity/briefness, and verbal/nonverbal signs. All units link the existing bayan-purpose research locator; audience and modern examples are explicitly educational applications, not historical quotations or independent source clearance. Structural checks include exact evidence, minimum counts, level and reference binding and zero approved corpus. No runtime or deployment changes, new dependencies or provider calls. Existing 24 drafts and zero approved remain. New CI pending; human subject/rights review and Ibn Tabataba curriculum still required.

## AI-07A.3.3 — Ibn Tabataba editorial curriculum candidate
Prior Jahiz 8470c85 passed Production QA 47610826493 and Editorial QA 47610826445. Added five offline units (coherence, word/meaning fit, image evidence, critical judgment, rhythm vs meter), ten original prose exercises at two levels, twenty answer alternatives and twenty gradual hints plus misconceptions/partial responses/transfer. Precommit direct structural checks pass; new CI pending. Revisited Iyar al-Shir via search: https://app.turath.io/book/6911 lists editor Abd al-Aziz al-Mani and Maktabat al-Khanji, https://khzanah.com/books/6911 contains indexed text about transitions and word/meaning fit, https://www.islambook.com/fa/library/heritage-0322ibntabataba-ciyarshicr lists chapters and states OpenITI CC BY-NC-SA 4.0. Direct opens of these and the registered Tunisian catalog failed; do not upgrade source status, infer edition year, claim pages, or import licensed text. Independent supplementary text inspected https://www.safahat.org/books/50259706/1.1/ for basis of prosody; author is Ahmad al-Hashimi, not Ibn Tabataba. No historical quotes or purported metrical verses in draft; primary source/rights/human review still pending. All 24 existing curation drafts and zero approved unchanged. Three specialized packs now 16 units/32 exercises/64 hints/64 acceptable alternatives. Next: AI-07A.4 review workflow and held-out evaluation preparation, no provider or live deployment before signoff. No database/runtime/dependency changes.

## AI-07A.4 — evaluation and approval preparation
Baseline 51e07d8 CI 2/2, 108 tests, offline development retrieval 17/21 and paraphrase 21/21; four development misses remain. Corrected four pedagogical examples, added inspected p.68 locator for simile distinction (no clearance), kept unresolved primary/rights gates. Added 56-item digest-bound read-only editorial queue, 16 new challenge passages/80 provisional labeled responses, regression verifying no unapproved export and distinct passages. No source or human approvals, no semantic model results, no production knowledge export. New CI pending. See docs/AI-07A-EVALUATION-REVIEW.md.

AI-07A.4 candidate 14587b0 verified: Production QA 47611981079 and Editorial QA 47611981014 passed, 110/110 tests, no failures/cancelled/skipped, lint 0 errors/1 existing warning. Read all 24 existing entries; 56-item review queue, 16 challenge passages/80 provisional responses, actual unapproved export denial verified. Source research now six locators but 8 candidate sources, zero approved; 16 specialized exercises have unresolved primary locators. Development retrieval misses subject-intro, direct-object, metaphor-intro, kinaya-intro remain; semantic evaluation and human clearance not executed. Next AI-07A.4B source clearance, retrieval remediation and independent review, not automatic AI-07B. No deployment/database/provider changes. See AI-07A-EVALUATION-REVIEW.md.
