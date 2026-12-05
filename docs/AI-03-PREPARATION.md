# AI-03 preparation — policy and corpus draft

Baseline: 882e9914f3839525dac507badafe821db056166e. This commit contains review artifacts only. It changes no application logic, model prompts, CI or deployment. Do not treat these files as active security controls or approved curriculum.

## Review and activation
- Policy draft is Arabic, versioned, with separate general/Majlis/mentor rules. Application owns routing, transitions, hints, source visibility, response kind, and visual state. Do not concatenate all policies into every prompt; compile the relevant subset once per mode and stage and measure its size.
- Provider-response schema matches the present source/quote/generated-field contract. The server must choose the exact expected branch; JSON Schema alone does not prove grounding or prevent prompt injection.
- The chapter specifies eight pedagogical phases and controlled explanations after difficulty. Current implementation has four custom-text stages, two hints, literature-only scope, a fixed single internal tester, three synthetic excerpts, limited local intent patterns and no controlled-definition/summary response. Keep these limitations explicit. Mapping and migrations require tests and educational approval; do not silently change them.
- Use the existing Markdown compiler only for approved entries with its exact JSON front matter. Drafts are kept separate and intentionally unapproved. Never use real student data in this internal host. Current live configuration rejects non-synthetic corpus; keep it so.
- Evaluation cases are human-review scenarios, not CI results. Build a held-out reviewed corpus, specify context for every scenario, measure p50/p95, invalid output and retrieval quality, and compare models with identical evidence. Weighting follows the technical chapter. Zero observed critical failures is a release gate, not an absolute guarantee.
- Next: local smoke test, curriculum review, integrate server-side policy loader and tests, broaden domain routing, stage-aware validation and source display metadata. Public access remains blocked until authentication, privacy and age eligibility are verified.

## Mascot
Use original vector asset for scalable idle artwork and aligned transparent WebP expressions for animated swaps. The UI derives expressions from confirmed application events, not the model's free text or a learner emotion classifier. No GIF/video. Support reduced motion and never use angry expression to grade a learner. The standalone asset preparation is a separate local artifact, not included in this policy commit.
