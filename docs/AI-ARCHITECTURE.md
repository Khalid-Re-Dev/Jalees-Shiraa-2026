# AI-02 · Internal literary dialogue service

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

The configured live model is `qwen/qwen3.8-27b`. The verified request uses hidden reasoning, reasoning effort `none`, JSON object output and a hard ceiling of 512 completion tokens. Temperature defaults to 0.2 and GROQ_TEMPERATURE accepts decimal values from 0 through 2. Groq lists this preview model with 131,072 context tokens and 16,384 maximum output tokens. Account availability may change. [Groq model card](https://console.groq.com/docs/model/qwen/qwen3.8-27b) · [Groq chat API](https://console.groq.com/docs/api-reference)

The service has no Qwen tokenizer dependency. Its temporary estimator budgets one token per UTF-8 byte of each message's content plus 64 tokens per two-message call for framing. This deliberately overestimates typical Arabic and can reject longer prompts. It cannot reproduce Groq's template or billing. The input cap is 4,096 estimated tokens per call, including verification. Byte limits remain independent: HTTP body and serialized messages 16,384 bytes each, retrieved evidence 1,400 bytes, generated content 4,096 bytes, upstream response 65,536 bytes.

For each turn the internal service emits allowlisted counters, outcome, estimated input and visible-output tokens, reported input/output totals, number of usage reports, completeness, provider wait and pipeline milliseconds. Missing usage is null when no reports were received. Partial totals include only reported calls. A truncated completion can still report token usage. Attempts count dispatched calls, including verification. Returned completions count successful provider envelopes before application validation. Failed-generation rate is failed turns with at least one dispatched call divided by all turns with a dispatched call since process start. Replays and pre-dispatch quota failures are excluded. Each HTTP response separately records status and elapsed server time. The smoke client measures through receipt of the response body.

## Local adult smoke test

Run from the repository root in a PowerShell session where the operator already configured GROQ_API_KEY. The child process inherits that key. The command sets the live gates only inside the child and creates an ephemeral loopback server, a random internal bearer and a temporary index from repository fixtures. It submits a fixed synthetic Arabic turn, checks the resulting explanation, revision, source and quotation, then closes the server. The report contains measurements and validation status. Exit code 0 requires a validated explanation. A failed probe can still consume provider quota.

~~~powershell
pnpm install --frozen-lockfile
pwsh -NoProfile -Command {
  $env:AI_PROVIDER = 'groq'
  $env:AI_LIVE = 'true'
  $env:AI_INTERNAL_TEST = 'true'
  $env:AI_ADULT_SYNTHETIC_TEST = 'true'
  $env:GROQ_MODEL = 'qwen/qwen3.8-27b'
  $env:GROQ_TEMPERATURE = '0.2'
  node scripts/smoke-qwen.mjs
  exit $LASTEXITCODE
}
~~~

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
