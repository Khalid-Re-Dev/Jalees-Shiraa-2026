# AI-05B — Integrated educational experience

## Local learner journey

Enter the authenticated dynamic mock assistant and choose **اختر جليسك**. The local selector offers the three existing mentor cards, the host's objective and foundation/advanced level. Advanced changes the independent-inference question. Once started, the session replaces selection with a stage list, mentor identity, objective, passage, current prompt, response and evidence fields, and expandable transcript. A transcript entry is created only when a turn commits. Hints, feedback, clarification and accepted contributions use the existing mascot event map. The reflection summary includes the learner's interpretations, quotations, hints and next practice step. Reset discards the in-memory record. Returning to the local assistant leaves the current session available for resumption during the same grant.

The host supplies the objective and exercise from its mentor configuration and validates the level. Existing start callers default to foundation. There is no new client control over evidence visibility, scores or stage. The public selector retains its availability notice, and the general assistant, static preview and restricted live allowlist retain their separate entry points. No learner messages or transcripts are stored in browser storage.

## Design reference and verification

The implementation reuses the approved mentor cards, shared page shell, IBM Plex Sans Arabic, panels, tokens, responsive workspace and eight-frame mascot implementation. The repository design notes point to the original Figma site and file; a detailed Majlis frame was unavailable for comparison. The new local session layout extends the implemented reference screens and remains subject to design review.

Chrome completed six sessions (all three mentors at 1280 and 390 pixels), including foundation and advanced setup, keyboard mentor selection, light/dark switching, reduced-motion preference, partial responses, alternative interpretations, quotations, feedback, reflection, transcript and reset. The Jurjani path exercised capped hints and cancellation/retry; the others skipped scaffolding when ready. Static preview and dynamic general assistant checks also passed. No horizontal overflow, unexpected console errors or failed asset responses were observed in those checks. Representative images accompany the local delivery.

## Pedagogical development diagnostic

Run node scripts/evaluate-guided.mjs. The 36 cases in tests/guided-development.json are developer-authored: twelve categories per mentor. They are separate from the frozen retrieval evaluation files. Each case starts an independent synthetic session and reaches analysis via the real engine. The diagnostic records whether the cited phrase is present and compares the resulting stage with the expected stage. It includes repeated attempts and explicit requests for help or a full answer.

On the AI-05A engine 28/36 matched. Five off-topic or contradictory rationales advanced and three concise readings were held. AI-05B requires another exercise-related idea beyond the cited words, detects simple denials that the quoted words occur, rejects copied text and permits short grounded responses. Final result: 35/36, including 27/27 cases expected to stay in analysis or receive scaffolding, and 8/9 intended advances. The remaining concise Jurjani reading, «النافذة تتصدر المشهد», requests elaboration. Other contradictions or unrelated statements that reuse domain words can still pass. A pedagogical linguistic judgment and an independent human-authored benchmark remain outstanding.

## Integration checkpoint

The pre-change cumulative patch reconstructed the 42 modified and seven new files at 6a8bdde. The local recovery bundle includes that snapshot, the AI-05B incremental patch and a final cumulative patch. Build products, browser profiles, screenshots, patch files and diagnostic logs live outside the repository diff. No dependency, deployment, provider credential or scientific approval is part of this increment.

Suggested review/commit order, after operator approval:

1. AI-04C.2 — scoped Arabic retrieval, host exercise binding and retrieval regression evidence.
2. AI-04D — loopback dynamic mock assistant, replay hardening and educator review package.
3. AI-05A — guided session engine, trusted routes, three synthetic exercises and project-origin migration.
4. AI-05B — integrated learner workflow, bounded transcript and pedagogy development diagnostic.

Earlier documents record the behavior at their respective checkpoints. This document supersedes AI-05A's foundation-only QA setup and minimal session panel. Release gates include educator-reviewed alternatives and counterexamples, verified scholarly locators and origin rights, design/accessibility review and an approved production identity/session lifecycle. Development counts cannot be used as mastery or readiness scores.
