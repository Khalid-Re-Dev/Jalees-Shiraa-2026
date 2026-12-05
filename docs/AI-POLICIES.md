# Internal dialogue policies

The internal bearer represents one synthetic tester. Each route selects its own session and mode on the server. Both share one principal quota. The client supplies only id, revision, op and text. Separate tokens for multiple testers, durable sessions, distributed quotas and production authentication require a different host binding.

| Decision | General Arabic Literary Assistant | Educational Majlis |
| --- | --- | --- |
| Evidence | Explicit general visibility and matching literary domain | Explicit Majlis visibility, mentor, domain, lesson and current stage |
| Generation | Answer the Arabic question in original language, supporting the explanation with a separate exact excerpt | Ask an open question, give an incremental hint or respond to the learner's attempt in Arabic using the current stage and mentor focus |
| Advancement | None | At most one stage after an earlier turn, a reflection of at least six words beyond a verbatim witness from the preceding source, the existing guided evaluation and a positive semantic review |
| Assistance | May explain meaning directly | Guided exploration starts with a question. After the first hint a substantive attempt is required for a stronger hint. The server caps help at two levels. Further hint requests return local guidance. |

An allowlisted Arabic follow-up such as «وضح أكثر» uses the latest validated excerpt in the same session and stage as its retrieval query. A fresh topic searches independently. Explicit out-of-domain requests, attempts to override instructions and direct solution requests in Majlis are screened locally. The Arabic patterns are a limited internal-test policy. An unfamiliar literary question with no eligible evidence returns insufficient knowledge.

Provider output must contain exactly the generated field requested by the application, one eligible source ID and its complete verbatim quote. Only application-built replies leave the service. Literal comparison precedes semantic review. Direct textual observations and neutral questions about a source word can be checked locally. Other generated interpretations, feedback, hints and transitions receive a separate review of grounding, relevance and premature disclosure. A malformed or negative verdict discards the draft and preserves the revision. A mock affirmative verdict exercises wiring only. Qualified human reviewers must evaluate disclosure, attribution and relevance before real learner use.

HTTP 200 kinds include explanation, question, feedback, hint, guidance, status and insufficient_knowledge. An unauthorized or invalid request is rejected, stale or conflicting revisions receive 409, quota exhaustion receives 429, a failed generation check receives 502, upstream unavailability receives 503 and a deadline receives 408. There are no automatic provider retries. A rejected or failed generation cannot consume a stage or a hint.

## AI-02 live testing

An adult internal operator must explicitly attest to synthetic-only testing with AI_ADULT_SYNTHETIC_TEST=true. The live host rejects any corpus containing legacy, real or unmarked excerpts. The operator is responsible for supplying only fictional turns. The smoke script fixes the message and corpus. Keep the shared test bearer local. Production and CI live startup are disabled.

The provider may return fluent Arabic containing scientific or linguistic errors. The source, quotation, stage, selective semantic review and hint gates apply identically across providers. Connectivity and JSON syntax alone cannot qualify an answer for educational use.

Diagnostics expose only stable categories for upstream authentication, model availability, throttling, invalid request, timeout, cancellation, network failure, invalid generation and service failure. Local quota exhaustion has no upstream diagnostic. For upstream errors the adapter uses HTTP status and selected machine codes, discards response text, and never logs keys, credentials, prompts, generated content or upstream error bodies.
