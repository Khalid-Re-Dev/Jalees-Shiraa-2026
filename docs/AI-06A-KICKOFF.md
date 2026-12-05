# AI-06A — Identity and persistence kickoff
2026-12-05 — development only, no database provisioned or migration applied.

## Baseline and STG-01 acceptance
- Branch base 89236538b859d43684071fb594a4339fc946fdbf; Production QA 47545692241 (88/88) and Protected Staging QA 47545692227 passed, including six mentor journeys on local HTTPS proxy.
- Render staging deploy dep-dca599brjlhs738ro2fg is live on Free; production remains dep-dca2u80jo6nc73a19fng at 972427734b30c7f3135093a47ac3fd80a75838f6.
- Operator confirmed online login, assistant and guided observation-to-analysis transition. Full real HTTPS acceptance still open: rotate previously disclosed access credential privately, set Auto Deploy Off and health check /healthz, verify anonymous denial and remaining journeys, confirm workspace no-overage safeguards. Never copy credentials or transcripts into the public repository.
- Keep the staging branch and main unchanged. This separate branch may prepare database work without releasing it. Do not repoint Render before acceptance.

## Educational acceptance findings (synthetic reproductions, not learner records)
- An exact quote typed only into the participation field does not satisfy the separate evidence input; the UI should explain the two fields or support selecting a passage span.
- Two non-contiguous snippets separated by punctuation fail the current contiguous literal substring check. Do not pretend they are one verbatim quote; support independently verified spans later.
- A semantically plausible brief explanation may fail keyword overlap rules. Preserve the distinction between quote authenticity and pedagogical adequacy. Provide focused feedback and accept valid paraphrases under a reviewed rubric; add negative controls and regression cases. No relaxation of source integrity.
- Schedule narrow usability fixes and regression coverage before student pilot; full semantic evaluation in AI-07B; original artwork/visual refinements in UI/UX phase. Mock remains mandatory in staging. No Groq, unapproved knowledge, real students, or source quotes promoted.

## AI-06A scope
Follow AI-06-PERSISTENCE-PLAN.md. Start with identity-owned session metadata only; no raw text, quotes, transcript, email profile, external provider, or knowledge promotion. Candidate SQL lives in supabase/migrations and must only be applied to a disposable test Supabase project after review and setup. No application runtime changes in this commit.
- Public table jalees_sessions: opaque UUID, auth.users owner, general/majlis kind, lifecycle, epoch, revision, creation and expiry. Authenticated read only for own active or completed unexpired sessions; reject anonymous-auth identities. No browser insert/update/delete. Explicit grants and RLS. Trusted server may write only after validating Auth subject and ownership; service role bypasses RLS and is NOT yet integrated. Future event/receipt storage and atomic compare-and-set operations must have separate ownership checks.
- Provisional privacy default: no raw learner content persisted until retention/consent/deletion policy approved. Metadata expiry is an access boundary, not automatic erasure; retention sweep and backup behavior still required. Do not use real accounts or real student data.
- Next: connect Supabase, verify isolated Free test project and cost limits, run migration and pgTAP in disposable DB; verify owner A/B, anon, anonymous Auth and unauthorized mutation. Build server-side identity adapter, then transactional repository and lifecycle conformance tests. Existing mock remains authoritative until replacement reviewed. Never place service role in browser or source.

## Acceptance
A1 actual database migration succeeds, RLS on, all grants and tests verified on disposable Supabase. A2 verified authenticated subject and expired/forged token rejection, no client-controlled owner; no anonymous access. A3 atomic revision and epoch checks, lease/replay/cancel/reset/delete, isolation and retention tests. A4 regression 88 baseline plus new tests, browser and deployment approval; do not deploy on STG while gates open.

References: https://supabase.com/docs/guides/database/postgres/row-level-security ; https://supabase.com/docs/guides/database/testing ; https://supabase.com/docs/guides/auth/managing-user-data .
