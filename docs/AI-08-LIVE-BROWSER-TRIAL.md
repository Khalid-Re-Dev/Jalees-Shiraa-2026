# AI-08 — Protected live browser trial: operator runbook

2026-12-06. Owner expressly authorized a fresh local trial of at most ten new real inference attempts, conditional on eligibility, current available quota and Free plan; no deployment or database change. The earlier ten-attempt trial remains exhausted. This is one additional grant, not recurring approval. No live calls have been performed for AI-08 at preparation time.

## Verified baseline
8d2d1c8adcb0119521010a478694d248cbe0125e: Production QA 47639071910, Synthetic Provider QA 47639071911, Delivery Browser QA 47639071840 all completed successfully. Prior tested implementation 10b1483 had 160/160 tests, and actual Chrome with scripted transport. No runtime code change needed for this operator trial. Launcher remains not independently executed on Windows here. Staging last verified 6fcc71c, public 9724277; no deployment or database action in this phase.

## Eligibility and current account check — mandatory before launch
Public official documentation reviewed on 2026-12-06:
- https://console.groq.com/docs/model/qwen/qwen3.8-27b — exact model ID, Preview status, JSON object support; not a production SLA.
- https://console.groq.com/docs/rate-limits — organization-level rate limits, account-specific input/output constraints may apply.
- https://console.groq.com/docs/billing-faqs — Developer is paid, Free has restrictions; do not upgrade.
- https://console.groq.com/docs/your-data — Inference ZDR is available in Data Controls.
- https://console.groq.com/docs/legal/services-agreement — adult access and applicable model/export law requirements.
Public docs do not establish the owner's current plan, remaining quota, location eligibility, actual ZDR setting or active model permission. Operator must personally confirm authorized adult status, lawful normal access and applicable model terms, Free plan (no paid upgrade), Inference APIs ZDR, sufficient remaining requests >=10 and daily token headroom >=46080, sufficient actual minute limits for the runtime's estimated 8000-token/minute cap, and no competing organization/project traffic. If uncertain, stop before entering CONFIRM; inspect organization limits/usage rather than assuming a project toggle is necessary. No workaround of provider restrictions. No real student data.

## One local grant
Approval identifier: AI08_20261206_PROTECTED_BROWSER_TRIAL_01. Use once on the trusted operator machine; never delete its used marker or issue a replacement without fresh authorization. The identifier is not a credential. The expiry is set immediately before launch to 25 minutes from the operator clock, within the implemented maximum 30 minutes. This approval is for the December 6 delivery trial only.

Use the existing development clone, preserve any untracked QA files, check current branch and exact tested baseline, install frozen lockfile and build. Node version per .node-version is 24.22.3 (or supported engines). Do not proceed on failed build or a different code revision. A documentation-only descendant with identical runtime files is acceptable after CI confirmation. Use the existing script:
```powershell
$expires = [DateTimeOffset]::UtcNow.AddMinutes(25).ToString('o')
.\scripts\run-protected-live-preview.ps1 -ApprovalId 'AI08_20261206_PROTECTED_BROWSER_TRIAL_01' -MaxRequests 10 -ExpiresUtc $expires
```
Only type CONFIRM when all conditions hold. Existing key via private masked prompt; never paste key or one-time URL into chat, GitHub or logs. Stop if startup fails; no repeated launch or calls. Local loopback only. No hosted activation.

## Fixed test plan
Open the private printed URL. Confirm label اختبار حي محمي · Groq. Select ما معنى النهر في المشهد؟ once (up to 2 calls including review). Check accepted reply and synthetic evidence. Navigate through اختر جليسك, choose الجاحظ, start foundation exercise, أنا مستعد. Submit fixed example for prior (no provider call). Then observation, analysis, inference, feedback, up to 2 calls each (8 total). Space provider-backed turns about 60 seconds apart to avoid minute-limit pressure, while inspecting responses. Do not use follow-up, reset, other mentor, hint, additional questions or retry in this run. If a verdict is not accept, response fails, quota ends, or the next stage differs from the expected sequence, stop and record; do not force progression. Expected maximum 10, not guaranteed use of all requests. Finish at reflection before submitting it: full guided journey alone can need ten calls, so this combined trial deliberately does not complete reflection/summary. Check logout and stop process Ctrl+C. No more inference even if headroom remains without explicit review. A local social response or non-provider stage is not proof of live inference.

## Evidence and acceptance
Capture only sanitized screenshots showing assistant label/reply/evidence and guided stages/verdict feedback; exclude private launch grant, cookies, keys, account identifiers. Report approximate elapsed time, final stage, errors, logout success, and Groq dashboard request/token deltas for exact model if available. The current runtime has no aggregate terminal JSON report; use console usage/logs and visual evidence, not the earlier CLI trial script. At most ten attempted calls, including failures; actual upstream usage may be unknown. Do not rerun to fill gaps. Acceptance requires both routes demonstrated with actual provider, correct scope/evidence/transition handling and confirmed logout, subject to quota and eligibility. Not full educational validation or production SLA. Hosted restart-safe budget and scientific content approval remain separate.
