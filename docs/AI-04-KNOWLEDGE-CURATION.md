# AI-04A — Knowledge curation foundation
Baseline aaaa2cb87cf81885b7584b94d854fd1cc6121f43. User completed the browser approval checklist; 61 tests and static build were previously verified. This phase creates an offline curation workflow, not a public knowledge release.

Eight bibliographic candidates were located using public catalog or publisher pages on 2026-12-05. Source URLs are discovery pointers, not a verified edition or reuse license. No text was copied from these books, and no scholar or rights reviewer has been impersonated. Ten draft topic cards cover the seven general domains and three mentors. All cards are unapproved and contain only authoring tasks, not textbook quotations.

Workflow:
1. Select the exact edition and check reuse rights for the passage, indexing, display, redistribution and provider processing. Public availability alone is not permission. Keep private source material out of Git.
2. Set a candidate source to cleared only after a real rights reviewer supplies edition, basis, evidence, reviewer ID and date.
3. Replace a topic card with a concise verified passage and exact locator, preserve its stable ID and choose scope. Mentor and general records are separate; no answer keys in visible evidence. Limit serialized evidence to the current 1400-byte budget. Review age appropriateness and educational accuracy.
4. Set entry status reviewed. Run node scripts/audit-knowledge.mjs --review-digests to generate the digest before approval; this command does not attest that the entry is approved. The review record binds exact entry and source metadata with SHA-256. Obtain an actual educator's approval of that digest and record their ID/date. A digest is not a signature or proof of reviewer authority. Trusted repository review is still required.
5. Run pnpm knowledge:audit. No approved entries is a valid preparation state, not readiness. The offline export is a separate non-synthetic review artifact; do not load it into the Groq internal test host.

Existing live synthetic-only guards and fixed prompt allowlist remain unchanged. Real content activation needs provider terms, authorized users, safety review, rights approval, and a production transport. No claim of reviewed curriculum or retrieval accuracy. No UI changes, new dependencies, or public deploy.
