# AI-06D — Integration & Security QA

Status: started, not release-approved. Baseline 2a20466bc3372acf648d227781c8bd23e71dddad. 2026-12-06 (operator local date, UTC+3).

## AI-06C2 closure
- CI on baseline: Production QA 47575222903 success; Protected Staging QA 47575222896 success; Checkpoint PostgreSQL Wire QA 47575223002 success, observed CHECKPOINT_POSTGRES_WIRE_PASS.
- Operator Windows smoke reported all four success markers: LIVE_CHECKPOINT_DB_CONNECTION_PASS, LIVE_CHECKPOINT_CONCURRENCY_RECEIPT_ISOLATION_PASS, LIVE_CHECKPOINT_RELOGIN_PROGRESS_REVOCATION_PASS, LIVE_CHECKPOINT_CLEANUP_PASS. Actual restricted transport and Supabase Auth, concurrent reservation calls with one winner, last receipt, owner isolation, guided reset, relogin progress, revocation and fixture cleanup. This is operator-reported live acceptance, not independently rerun by the agent; strict overlapping database lock timing not measured.
- Independently queried isolated Supabase database: 2 original synthetic accounts, zero Auth sessions/checkpoints/leases/receipts. Two pooled connections initially visible, subsequently zero. Returned executor to NOLOGIN; password unchanged. Verified no superuser/BYPASSRLS/CREATEROLE/CREATEDB. No deployed service depends on this role yet.
- Render latest deploys unchanged: public 972427734b30c7f3135093a47ac3fd80a75838f6, protected staging 89236538b859d43684071fb594a4339fc946fdbf. No redeployment, main merge, live AI, knowledge promotion or paid resources.

## First AI-06D verification
Executed `supabase/tests/manual/ai06d_actor_boundary_checks.sql` on actual isolated PostgreSQL, rollback-only, synthetic fixtures: 9/9 passed. Valid actor, mismatched subject, expired Auth session, expired token deadline, anonymous actor, banned actor, elapsed wall-clock deadline rejects pending commit, unchanged revision, authorized cleanup. The elapsed test passes a synthetic deadline to the trusted SQL function; it does not prove expiry of an actual signed JWT over HTTP. Temporary SET ROLE grant rolled back. Independent post-test query: 2 users, zero auth sessions/checkpoints/leases/receipts, NOLOGIN, postgres SET grant false.

## Remaining gates
1. Review gateway logout/revocation and cancellation races (including ambiguous DB commit and open retries), lifecycle and ownership across independent browser contexts. Test actual signed JWT expiry and overlapping lock contention, not merely sequential requests.
2. Verify progress-only archive/reset semantics, user-facing privacy and deletion wording. Exact dialogue/evaluator resume and raw learner text storage are intentionally unavailable; archive UI remains unimplemented.
3. Full account-mode browser acceptance, desktop/mobile RTL and both themes. Use synthetic fixtures and mock generation; no secrets or raw transcripts in reports.
4. Close STG operational gates (rotate exposed operator secret privately, disable auto deploy, health check, billing safeguards, HTTPS acceptance). Confirm retention and restore policy and review rollback plan before deployment.
5. AI-06E only after gates pass and operator deployment approval. Re-enable restricted role only when needed. No admin credentials in runtime, no Codex/Groq, no paid plan.

No new runtime code or migrations in this checkpoint. Future checks must report actual results and limitations.

## AI-06D runtime hardening candidate
- A lost commit acknowledgement may be reconciled only while the original generated response is still in memory: exact stored epoch/revision/projection and HMAC-bound replay receipt, with fresh identity checks before and after. No regeneration, no transcript restoration, no acceptance from revision alone. Cancellation or missing/mismatched receipt fails closed; unresolved ambiguity still requires reading archived progress/reset. Opening a checkpoint remains non-idempotent if the DB response is lost; not solved here.
- Guided persistent busy guard now remains held through delivery reauthorization, preventing reset during this boundary. Protected access page explains progress-only availability, logout/reset and physical deletion limitations. No public UI redesign.
- Added fault injection for lost acknowledgement, missing receipt, cancellation, guided reset during delivery and privacy wording. Added full migration-based PostgreSQL concurrency test in disposable CI (minimal Auth schema fixture, not a live Supabase Auth/browser test). CI verification pending. Existing actual cloud data and Render unchanged.

## AI-06D.2 verification — 2026-12-06 local date
- At 0493f1e7739f55b71dc7b3997d5ba48fb1e7353f, all three CI jobs passed. Production QA 47577919170: 102/102 tests, 0 failed/cancelled/skipped, strict typecheck, lint 0 errors/1 existing warning, knowledge evaluation, both benchmarks, static build/export. Logs verified acknowledgement rejection, cancellation and persistent gateway regression.
- Checkpoint PostgreSQL Wire QA 47577919200: observed CHECKPOINT_POSTGRES_WIRE_PASS, CHECKPOINT_POSTGRES_OVERLAP_PASS, CHECKPOINT_POSTGRES_REVOCATION_RACE_PASS. Actual PG17 locks: two distinct executor pools were blocked simultaneously on a held row lock, then one lease won; queued commit behind an Auth-session deletion was rejected with 403, revision stayed unchanged, cleanup counts zero. Minimal local Auth schema fixture; does not prove live Auth/JWT expiry or Render concurrency.
- Protected Staging QA 47577919186 passed existing secret-only browser checks, not actual account-mode browser/persistence acceptance. Remaining gates in this report still apply. No new cloud migration, login-role activation, or deployment.

## AI-06D.3 — account browser integration candidate
Added a branch-only account-browser CI job with real Chromium, actual static export, local HTTPS proxy, restricted executor on disposable PostgreSQL 17 with all three checked-in migrations, and the real identity adapter using a locally signed synthetic JWT/Auth transport fixture (not cloud Supabase Auth). Two browser contexts (1280/390), theme persistence, general and guided UI turns, owner isolation, forbidden active deletion and forged owner field, logout/relogin and progress-only archive checks, external revocation and elapsed fixture-token expiry, cleanup. No cloud credentials or real users; no production changes. CI pending. Archive checks through browser fetch, not an archive UI. Live Supabase account browser acceptance and real Supabase-issued JWT expiry remain open.

## AI-06D.3 verified
At 03a23c2 all three workflow groups succeeded (47578622615, 47578622743, 47578622739). Account browser log independently confirms ISOLATION, ARCHIVE_RELOGIN_DELETE, REVOCATION_EXPIRY and CLEANUP PASS markers. Actual Chromium and disposable PG17, local signed Auth fixture only; real cloud account browser remains pending.

## AI-06D.4 candidate — retention and progress-only archive
Added a protected assistant-only archive panel gated by server capability and exact staging origin. Explicit loading, refresh, hide, confirmation before deletion, owner-scoped cleanup, no local persistence or dialogue reconstruction. Current local attached checkpoints cannot be deleted via this panel (server remains authoritative; other same-owner contexts may invalidate a record). 24h means availability from creation, not guaranteed physical deletion; explicit owner sweep and cascade, no background global cleanup or backup erasure claim. CI browser suite now tests archive controls and expired synthetic rows with dependent receipts, isolation and cleanup on actual disposable PostgreSQL. CI pending. No new migration or cloud deployment; real Auth browser, automatic cleanup policy/backup review, ambiguous open retry and STG closure remain open.
