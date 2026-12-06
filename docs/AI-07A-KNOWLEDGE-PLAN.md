# AI-07A — Knowledge Engineering kickoff

## Scope and evidence
2026-12-06. Branch feat/ai-07a-knowledge-engineering from ae976e5 (AI-06 baseline CI 3/3 passed). No deployment, no live provider, no database writes. Operator's hosted Al-Jahiz foundation council completed in browser; read-only Supabase confirms completed/reflection, revision 15, attempts 11, hints 2. General checkpoint revision 5 remains. Do not delete either without approval. Live A/B API acceptance passed previously. Remaining security/UX gates: hosted external revocation/elapsed JWT expiry, generic login errors, other live browser journeys/accessibility, backup/restore and retention policy before real learners. Knowledge work isolated from these open release gates.

Existing corpus: eight candidate reference records, 24 unapproved authored drafts, empty review manifest. Preserve current curation pipeline and IDs. No claims about editions, locators, rights or historical quotations without actual verification. Existing mentor exercises differ from deployed synthetic exercises; rubrics bind the editorial exercise IDs and literal passages, not the current runtime. The screenshot exercise is evidence of UX limitations, not a historical quotation.

## AI-07A.1 deliverables
- Three draft offline rubrics mapped to existing mentor exercise entries: objectives, literal evidence, alternative acceptable interpretations, partial answers, misconceptions, two gradual hints, question and reflection.
- Six draft human review cases derived from observed assistant and council UX; evaluate greeting, explanation, ambiguity, evidence selection and paraphrase handling.
- Automated structural checks for literal evidence, draft-only isolation and reference linkage. These do not measure semantic correctness, provider output or pedagogical validation.
- Editorial CI on isolated branch; reuse frozen dependencies and existing retrieval diagnostics. No runtime code or source approvals.

## Remaining editorial gates
1. Verify source editions/locators/rights directly from exact primary sources, review authored explanations separately from verbatim quotations. Record source clearance with human reviewer, review digest and independent approval. Never fabricate metadata; keep unknowns null.
2. Expand reviewed concept coverage and mentor progression; distinguish original project material from citations. Prioritize Al-Jurjani's nazm, word order, omission, imagery and rhetoric, then the other mentors. Existing three passages are initial fixtures, not a complete curriculum.
3. Review rubric alternatives, counterexamples, evidence sufficiency, hint progression and level appropriateness with human subject expert; keep answers/rubrics outside learner-facing retrieval. Add independent held-out cases.
4. Measure retrieval and response quality separately. Approval count remains zero until human signoff. No production index export, live model or public release in this step.
5. AI-07B only after accepted knowledge package and separate provider/cost/security review. Existing mock repetition and lexical acceptance are known defects, not solved by this commit.

## AI-07A.2 — source research
AI-07A.1 0f36f6e passed Editorial QA 47609769688 and Production QA 47609769643. Research report covers all eight candidate records: three directly inspected texts and five locators, one publisher bibliography, four search-only candidates; two publisher public-domain statements recorded. No candidate promotion, historical quote ingestion or runtime change. Original inaccessible sources and edition/rights review gaps recorded explicitly. See docs/AI-07A-SOURCE-RESEARCH.md and knowledge/evaluation/source-research.json. New regression and CI pending; human approval remains required.

## AI-07A.3 — Jurjani editorial curriculum candidate
Prior source-research CI 381816d passed 2/2. Six draft units (nazm, word order, ellipsis, simile, metaphor, kinaya), 12 two-level original exercises, evidence and alternative interpretations, partial answers, misconceptions, hints and transfer. Two units link directly inspected research locators; four search leads unresolved. Offline-only, no runtime corpus additions, 24 original drafts and zero approved unchanged. Structural test added. See docs/AI-07A-JURJANI-CURRICULUM.md. CI pending. No deploy or AI provider.

## AI-07A.3.2 — Jahiz editorial curriculum
Previous Jurjani candidate 653ab89 failed both workflows on one missing misconception. Corrected without changing test criteria in c3b0905; Production QA 47610624327 and Editorial QA 47610624348 both passed. Added five offline Jahiz units with ten two-level original exercises, twenty acceptable answer alternatives, twenty progressive hints, partial responses, twenty misconceptions, literal evidence and transfer tasks. Reopened the digital Bab al-Bayan at https://www.safahat.org/books/71716470/1/ and inspected the opening definition, communicative clarity/briefness, and verbal/nonverbal signs. All units link the existing bayan-purpose research locator; audience and modern examples are explicitly educational applications, not historical quotations or independent source clearance. Structural checks include exact evidence, minimum counts, level and reference binding and zero approved corpus. No runtime or deployment changes, new dependencies or provider calls. Existing 24 drafts and zero approved remain. New CI pending; human subject/rights review and Ibn Tabataba curriculum still required.
