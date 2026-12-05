# AI-06 proposal — Identity, persistence and session lifecycle

**Decision requested:** approve the data boundaries and acceptance tests before implementing production authentication or database access. The current static export and local synthetic services remain separate.

## Ownership and records

| Proposed record | Purpose and boundary |
| --- | --- |
| Session | Opaque ID, authenticated owner ID, kind, lifecycle state, epoch, revision, creation/expiry and deletion timestamps. Resolve identity on the server. The browser cannot assign ownership. |
| General conversation | Conversation-specific domain context and bounded turns. Reconstruct follow-up context from authorized evidence and the current session revision. |
| Educational session | Immutable mentor, exercise version, lesson, objective, level, policy version and knowledge snapshot. Store current stage, attempts and hint counters separately from general dialogue. |
| Educational event | Ordered accepted command and observable outcome, e.g. evidence cited, hint delivered, clarification or transition. Keep source version and bounded offsets where feasible. Derived summaries reference the last included revision. |
| Request receipt | Unique session/epoch/request ID, canonical payload digest, committed revision and bounded replay result. Include visibility version and expiry. Reject mismatched replay. |
| Knowledge version | Stable origin, supporting reference, exact locator, reviewed digest, rights approval and scope. A session binding must never override revocation or draft isolation. |

## Authentication, RLS and writes

Propose Supabase Auth with server-side token validation and PostgreSQL. Use the validated subject, never a learner-supplied owner. Enable RLS on every learner table before granting access. For reads, require owner equality or a child record joined to an owned session. For writes, prohibit client mutation of stage, owner, scope, exercise, summary, revision and review fields. Test both row visibility and write checks. Keep editorial approval in a separate restricted role. Keep service credentials exclusively on the server; any privileged operation must enforce ownership itself. No anonymous access to learning history.

For a turn, authorize owner and active epoch, acquire a revision-conditional lease and validate the request digest. Perform slow generation outside the database transaction. Recheck cancellation, revision, lease, expiry and evidence visibility before atomically writing the event, projection, receipt and new revision. Release failed leases with bounded expiry. Replay returns the original result only while authorized. Reset rotates the epoch transactionally. A stale completion cannot commit across reset, revocation, account switch or deletion.

## Privacy, migration and acceptance

Decide with the operator and educators whether raw learner text is needed at all. Default to bounded event metadata, evidence references and coarse operational metrics. Do not put message bodies, bearer values or quotes in logs. Establish consent/access rules, retention periods for text, events, receipts, backups and audit records, export and deletion semantics, and backup expiration before collecting production data. Summaries and projections must follow deletion of their source session. Do not promise immediate removal from backups without a tested retention policy.

Introduce an in-memory/persistent repository boundary around existing session creation, validated commit, receipt lookup, reset and deletion. Start with disposable synthetic accounts and fixtures in an isolated environment. Do not import local QA transcripts or unapproved drafts. Compare both implementations on the existing conformance suite before any rollout. Preserve the static deployment until hosting and authentication flows receive approval.

Required integration tests: cross-account list/read/update/delete denial through RLS and gateway; forged owner/role, expired token and anonymous access; simultaneous turns at one revision; replay with changed payload; late completion after cancel/reset/revocation; lease timeout and crash recovery; independent general/Majlis state; immutable published knowledge versions and denied withdrawn passages; summary rebuild and deletion of derived records; retention sweep, restore and privacy-safe telemetry. Rollout requires isolation tests on a real test PostgreSQL instance and an explicit rollback plan.
