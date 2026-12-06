import type { Provider } from './dialogue.ts'
import { createLocalTrialAdapter } from './provider-adapter.ts'
import { Failure } from './pipeline.ts'

/**
 * Isolated per-run budget for adult synthetic QA, not a deployed runtime.
 * The injected provider must be trusted; use the existing fixed Groq transport.
 * No account or billing verification here. No automatic retry or failover.
 * The caller must independently verify free plan, remaining quota and authorization.
 */
export function createGroqTrialProvider(transport: Provider, maxRequests = 10): Provider {
  if (!Number.isSafeInteger(maxRequests) || maxRequests < 1 || maxRequests > 10)
    throw Error('Invalid trial request limit')
  let attempts = 0
  let inFlight = false
  let stopped = false
  const bounded = createLocalTrialAdapter(async request => {
    if (stopped || inFlight || attempts >= maxRequests)
      throw new Failure(429, 'provider_rate_limit')
    request.signal.throwIfAborted()
    attempts++
    inFlight = true
    try {
      const result = await transport(request.messages.map(m => ({...m})), request.maxTokens, request.signal)
      // Usage is required for the trial, including on zero-token synthetic fixtures.
      const usage = result?.usage
      if (!usage || !Number.isSafeInteger(usage.prompt_tokens) || usage.prompt_tokens < 0 ||
          usage.prompt_tokens > 4096 || !Number.isSafeInteger(usage.completion_tokens) ||
          usage.completion_tokens < 0 || usage.completion_tokens > request.maxTokens)
        throw new Failure(422, 'invalid_generation')
      return result
    } catch (error) {
      stopped = true
      throw error
    } finally {
      inFlight = false
    }
  }, {inputBytes:4096,timeoutMs:10000})
  // Stop on invalid response/timeout at the adapter boundary as well. A competing
  // request is rejected without opening another transport or releasing the first.
  return async (messages, maxTokens, signal) => {
    if (signal.aborted) throw new Failure(408, 'cancelled')
    if (stopped || inFlight || attempts >= maxRequests)
      throw new Failure(429, 'provider_rate_limit')
    try {
      return await bounded(messages, maxTokens, signal)
    } catch (error) {
      // Conservative: even an adapter-level rejection ends the experiment.
      stopped = true
      throw error
    }
  }
}
