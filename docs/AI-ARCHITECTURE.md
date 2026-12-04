# AI-01B · Internal literary dialogue service

The static export is independent of the Fastify process. The backend runs with Node 24.22.3 and strict TypeScript. The original .mjs entry points delegate to the typed compiler, BM25 index, pipeline and HTTP harness. The new routes use the same quota, session lock, cancellation, replay ledger, retrieval cache and metrics. The application owns the mode and educational state. See [policies](AI-POLICIES.md) and [knowledge intake](AI-KNOWLEDGE.md).

## Running a synthetic session

From the repository root in PowerShell, use a local working directory and a freshly generated bearer. This example starts a mock-only listener on 127.0.0.1:3101. Both modes are available to the single internal tester. Restarting clears sessions and quotas.

~~~powershell
pnpm install --frozen-lockfile
New-Item -ItemType Directory -Force .tmp | Out-Null
node server/ai/compile.mjs tests/ai-fixtures .tmp/fixture-index.json
$env:AI_INTERNAL_TEST='true'
$env:AI_INTERNAL_TOKEN=(node -p "require('node:crypto').randomBytes(32).toString('hex')")
$env:AI_INDEX='.tmp/fixture-index.json'
$env:AI_PROVIDER='mock'
node server/ai/app.ts
~~~

POST /internal/ai/general or /internal/ai/majlis with an Authorization bearer and application/json. A first request can use `{"id":"first","revision":0,"op":"message","text":"النهر"}`. The response supplies the next revision, text, kind, stage and any validated source and quote. Repeat the identical request to replay the committed response. The general and educational routes maintain independent revisions. The HTTP response is private and non-cacheable. See .env.example for the disabled startup configuration.

## Provider and budgets

The adapter boundary accepts messages, a completion-token ceiling and an abort signal. The Groq adapter pins HTTPS to api.groq.com, forbids redirects and retries, uses JSON object mode, rejects truncated completions, and bounds response transport at 65,536 bytes. Live mode requires all explicit gates in configuredProvider, an internal credential and the reviewed model ID. CI and test configurations reject live selection. Production startup is blocked.

The selected model is `llama-3.1-8b-instant`. Groq documents 131,072 tokens of context and a maximum of 131,072 output tokens subject to shared context. The application requests at most 512 completion tokens with `max_completion_tokens`. It counts the system and user content with the Llama 3.1 BPE vocabulary plus a 64-token reserve for the two-message chat template. Input is capped at 4,096 estimated tokens. Byte ceilings apply separately to the HTTP body (16,384), serialized input including allowance (16,384), retrieved excerpts (1,400) and returned completion content (4,096). Returned usage is recorded separately from estimates. Local template estimates and mock timing require live calibration under separate authorization.

[Groq model card](https://console.groq.com/docs/model/llama-3.1-8b-instant) · [Groq chat API](https://console.groq.com/docs/api-reference) · [Meta Llama 3.1 message framing](https://www.llama.com/docs/model-cards-and-prompt-formats/llama3_1/)

## Original ARVP interface and baseline behavior

The server module adds a source-selection dialogue turn to Jalees. The student sees an authored Arabic stage question and, when supported, an exact reviewed passage. The model selects evidence. Restricting its output to a selection and proposed stage makes local grounding checks possible at low cost. This first implementation supports the four custom-text stages. Mentor-specific dialogue, hints, explanations and grading remain with their existing application flows.

## Service boundary

Run on Node 24 in a trusted backend. The static site has no provider credentials or AI route. The HTTP factory accepts POST /v1/message with a bearer credential and a JSON body containing id, revision, op and text. The client supplies an opaque unique request ID and its last accepted revision. The service returns a revision, stage, text and optional source and quote.

At startup the host wires the following factories once. The synthetic HTTP harness in tests/ai-support.mjs exercises the same entry point.

~~~js
const index = loadIndex(indexPath)
const provider = chatProvider({ endpoint, model, apiKey })
const handle = createPipeline({ index, provider, policy, metrics })
const server = createAiServer({ resolve, handle, observe })
~~~

The host supplies resolve(credential, signal) to authenticate the caller, authorize access and return {principal, state}. Return the same server-owned session object per active session. Initialize it with session(owner, lesson, stage). The required policy callback checks student safety, lesson permissions, current educational rules and eligibility for the specific request. An absent or unsuccessful allow decision blocks every route, including replay. Lesson IDs and stages come from server state. An application integrating mentor profiles, study guides or misconceptions must apply their rules in this callback before allowing a turn. The repository contains a synthetic test binding. A production identity system, student safety classifier, durable session store and curriculum approval workflow are deployment dependencies.

## Corpus and retrieval

Compile a trusted directory before service startup using `node server/ai/compile.mjs reviewed-directory index.json`. Use one student-visible excerpt per Markdown file and a single-line JSON front matter header between two lines containing three hyphens. Required fields are a globally unique id, lesson, integer stage (0–3) and approved set to true. A curator must approve both the excerpt and its visibility at that stage. Keep answer keys and private material outside this directory. The compiler rejects unknown fields, duplicate IDs, oversized excerpts and missing approvals. It removes trailing file whitespace while preserving the internal passage verbatim. The digest detects inconsistency and identifies versions. Custody of the artifact establishes provenance.

The compiler builds postings, term frequencies and document lengths. Startup validates the artifact and builds a single in-memory search object. Each query traverses its matching postings and filters by lesson and stage. BM25 uses k1 = 1.2 and b = 0.75 with corpus-wide document frequencies. Search keys use NFKC, diacritic and tatweel removal, alef folding, final ya and ta marbuta normalization, limited article removal and a small stop list. Two explicit synonym pairs expand once at weight 0.35. The quote always comes from the original string. Positive-scoring candidates are ranked with stable source order as the tie breaker and packed whole within the budget. Lexical overlap can still select a weak match. Dialect, morphology, multiword synonyms and large-corpus latency need labeled evaluation before considering embeddings or a vector database.

The 128-entry LRU stores approved excerpts only. Its key hashes version, normalized terms, lesson, stage and budget. Reload a newly compiled index by constructing a replacement pipeline at startup. Revision changes create a fresh cache. Cache access never requires reading the source Markdown.

## Routing and budgets

After request shape, ownership, quota and revision checks, the pipeline overlaps the asynchronous policy check with local routing and retrieval. The CPU portions run on the Node event loop. Fast status reads return the current authored question. Standard messages with eligible evidence use one completion. A review flag or a proposed advancement triggers one separate semantic verification. A negative verdict, malformed output, invalid source, altered quote or provider failure yields a local follow-up at the same stage. Empty retrieval consumes zero calls. Advancing requires host permission, a reflection and exact evidence checked against the trusted passage using Jalees’s existing guided evaluation, plus an affirmative semantic review. The service limits advancement to one stage. No model text streams to the student.

Defaults are 4096 input units per call, 1400 retrieval units, and 512 output units. Units conservatively count UTF-8 bytes for byte-level tokenizers. Serialized prompt cost includes a 64-unit framing allowance. Verify the tokenizer and framing for the chosen model before enablement. The HTTP adapter passes the output token cap and the pipeline additionally caps returned bytes. Context retains the last three successful source/stage pairs, so it cannot resolve arbitrary conversational references. Selective verification obeys the same budgets and deadline as generation.

Node fetch reuses origin connections. The pipeline deadline is 4.5 seconds and the HTTP deadline is 6 seconds. Cancellation interrupts provider fetches and prevents late commits. Automatic retry count is zero because an ambiguous POST may already be billable. Default quota is 30 requests per authenticated principal per minute with at most 2048 active principal counters. Session locking, monotonically increasing revisions and a 16-entry per-session replay ledger prevent conflicting writes or duplicate generation. A replay consumes quota, rechecks policy and succeeds only at the saved reply revision. Server responses specify private, no-store. Session objects and limits are process-local. For multiple replicas or restarts, supply transactional shared state, atomic idempotency and distributed rate limiting before serving real sessions.

## Observability

The metrics callback receives milliseconds for validation, routing, retrieval, context, provider, output validation, pipeline total and local elapsed time (pipeline total less provider waits). Overlapping timers should be interpreted separately. It also receives path, outcome, completion attempts, input and output budget units, reported provider token counts, usage-report count and an optional retrieval cache hit. Aggregate cache hits over retrieval operations only. A second HTTP hook reports duration through response enqueue and status. The benchmark client times through body receipt. Neither callback includes messages, quotes, credentials or session identifiers.
