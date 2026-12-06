import { Readable } from 'node:stream'
import type { ReadableStream } from 'node:stream/web'
import { object } from './dialogue.ts'
import type { Provider, State, Turn, Reply } from './dialogue.ts'
import { createServer } from 'node:http'
import { Failure } from './pipeline.ts'

async function readLimited(stream: AsyncIterable<Uint8Array>, limit: number) {
  const parts = []
  let size = 0
  for await (const part of stream) {
    size += part.length
    if (size > limit) throw new Failure(413)
    parts.push(part)
  }
  return Buffer.concat(parts).toString('utf8')
}

export const modelId = 'qwen/qwen3.8-27b'
const groqEndpoint = 'https://api.groq.com/openai/v1/chat/completions'

async function upstreamError(response: Response) {
  // Only inspect a bounded machine code. Never retain error.message, headers or failed_generation.
  let code: unknown
  if (response.body && [400,403,422].includes(response.status)) {
    try {
      const body = JSON.parse(await readLimited(Readable.fromWeb(response.body as ReadableStream<Uint8Array>),8192))
      code = body?.error?.code
    } catch { /* use the status mapping if the code is unavailable */ }
  } else { await response.body?.cancel() }
  if (response.status === 404 || ['model_not_found','model_decommissioned','model_permission_blocked_project','model_permission_blocked_org'].some(known => code === known))
    return new Failure(503,'model_unavailable')
  if ([401,403].includes(response.status)) return new Failure(503,'authentication_failure')
  if (response.status === 429) return new Failure(429,'provider_rate_limit')
  if ([408,504].includes(response.status)) return new Failure(408,'timeout')
  if (code === 'json_validate_failed') return new Failure(422,'invalid_generation')
  if (response.status >= 400 && response.status < 500) return new Failure(503,'invalid_provider_request')
  return new Failure(503,'provider_failure')
}

export function chatProvider({ endpoint, model, apiKey, temperature = 0.2 }: {
  endpoint:string; model:string; apiKey:string; temperature?:number
}): Provider {
  if (endpoint !== groqEndpoint || model !== modelId || !apiKey?.trim() ||
      !Number.isFinite(temperature) || temperature < 0 || temperature > 2) throw Error('Invalid provider config')
  return async (messages, maxTokens, signal) => {
    if (!Number.isSafeInteger(maxTokens) || maxTokens < 1 || maxTokens > 512) throw new Failure(503,'invalid_provider_request')
    try {
      signal.throwIfAborted()
      const response = await fetch(endpoint, {method:'POST', redirect:'error', signal,
        headers:{authorization:'Bearer ' + apiKey, 'content-type':'application/json'},
        body:JSON.stringify({model,messages,max_completion_tokens:maxTokens,temperature,stream:false,
          reasoning_effort:'none',reasoning_format:'hidden',response_format:{type:'json_object'}})})
      if (!response.ok) throw await upstreamError(response)
      if (!response.body) throw new Failure(422,'invalid_generation')
      const raw = await readLimited(Readable.fromWeb(response.body as ReadableStream<Uint8Array>),65536)
      const parsed: unknown = JSON.parse(raw)
      const choice = object(parsed) && Array.isArray(parsed.choices) ? parsed.choices[0] : null
      const reported = object(parsed) ? parsed.usage : undefined
      const usage = object(reported) && typeof reported.prompt_tokens === 'number' && typeof reported.completion_tokens === 'number' &&
        [reported.prompt_tokens,reported.completion_tokens].every(n => Number.isSafeInteger(n) && n >= 0)
        ? {prompt_tokens:reported.prompt_tokens,completion_tokens:reported.completion_tokens} : undefined
      if (!object(choice) || choice.finish_reason !== 'stop' || !object(choice.message) || typeof choice.message.content !== 'string')
        throw new Failure(422,'invalid_generation',usage)
      return {content:choice.message.content,usage}
    } catch (error) {
      if (signal.aborted) throw new Failure(408,signal.reason?.name === 'TimeoutError' ? 'timeout' : 'cancelled')
      if (error instanceof SyntaxError || (error instanceof Failure && error.status === 413)) throw new Failure(422,'invalid_generation')
      if (error instanceof Failure) throw error
      throw new Failure(503,'network_failure')
    }
  }
}

/** Candidate OpenRouter adapter. Never selected by an existing launcher.
 * A separately verified free model and explicit provider allowlist are required.
 * No paid fallback, no training-enabled routing, no retries.
 */
export function openRouterProvider({model,apiKey,providers}:{model:string;apiKey:string;providers:readonly string[]}):Provider{
  if(!/^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*:free$/.test(model)||!/^sk-or-v1-[A-Za-z0-9_-]{20,200}$/.test(apiKey)||!Array.isArray(providers)||providers.length<1||providers.length>3||providers.some(p=>!(/^[a-z0-9][a-z0-9._/-]{0,80}$/i.test(p))))throw Error('Invalid OpenRouter config')
  const only=[...providers]
  return async(messages,maxTokens,signal)=>{
    if(!Number.isSafeInteger(maxTokens)||maxTokens<1||maxTokens>512)throw new Failure(503,'invalid_provider_request')
    try{
      signal.throwIfAborted()
      const response=await fetch('https://openrouter.ai/api/v1/chat/completions',{method:'POST',redirect:'error',signal,
        headers:{authorization:'Bearer '+apiKey,'content-type':'application/json'},
        body:JSON.stringify({model,messages,max_tokens:maxTokens,temperature:0.2,stream:false,response_format:{type:'json_object'},
          provider:{only,allow_fallbacks:false,require_parameters:true,data_collection:'deny',zdr:true,max_price:{prompt:0,completion:0,request:0}}})})
      if(!response.ok)throw await upstreamError(response)
      if(!response.body)throw new Failure(422,'invalid_generation')
      const parsed:unknown=JSON.parse(await readLimited(Readable.fromWeb(response.body as ReadableStream<Uint8Array>),65536))
      const choice=object(parsed)&&Array.isArray(parsed.choices)?parsed.choices[0]:null
      const usage=object(parsed)?parsed.usage:undefined
      if(!object(parsed)||parsed.model!==model||!object(usage)||usage.cost!==0||
        typeof usage.prompt_tokens!=='number'||typeof usage.completion_tokens!=='number'||
        ![usage.prompt_tokens,usage.completion_tokens].every(n=>Number.isSafeInteger(n)&&n>=0)||
        !object(choice)||choice.finish_reason!=='stop'||!object(choice.message)||typeof choice.message.content!=='string')
        throw new Failure(422,'invalid_generation')
      return {content:choice.message.content,usage:{prompt_tokens:usage.prompt_tokens,completion_tokens:usage.completion_tokens}}
    }catch(error){
      if(signal.aborted)throw new Failure(408,signal.reason?.name==='TimeoutError'?'timeout':'cancelled')
      if(error instanceof SyntaxError||(error instanceof Failure&&error.status===413))throw new Failure(422,'invalid_generation')
      if(error instanceof Failure)throw error
      throw new Failure(503,'network_failure')
    }
  }
}

type Identity = {principal:string;state:State}
// resolve receives a bearer credential and must resolve both identity and session server-side.
export function createAiServer({ resolve, handle, observe = () => {}, timeout = 6000 }: {
  resolve:(token:string, signal:AbortSignal)=>Promise<Identity|null>|Identity|null
  handle:(args:Identity & {request:Turn;signal:AbortSignal})=>Promise<Reply>
  observe?:(sample:{total:number;status:number})=>void;timeout?:number
}) {
  const server = createServer({ maxHeaderSize:8192, requestTimeout:timeout }, async (req,res) => {
    const started = performance.now()
    const controller = new AbortController()
    const timer = setTimeout(() => { controller.abort(); res.destroy() }, timeout)
    res.once('close', () => controller.abort())
    res.setHeader('cache-control','private, no-store')
    res.setHeader('content-type','application/json; charset=utf-8')
    try {
      if (req.method !== 'POST' || req.url !== '/v1/message') throw new Failure(404)
      const bearer = /^Bearer (.{1,2048})$/.exec(req.headers.authorization ?? '')
      if (!bearer) throw new Failure(403)
      const identity = await resolve(bearer[1], controller.signal)
      if (!identity?.principal || !identity.state) throw new Failure(403)
      let request
      try { request = JSON.parse(await readLimited(req, 16384)) }
      catch (e) { throw new Failure(e instanceof Failure ? e.status : 400) }
      const reply = await handle({ ...identity, request, signal:controller.signal })
      res.end(JSON.stringify(reply))
    } catch (e) {
      res.statusCode = e instanceof Failure ? e.status : controller.signal.aborted || (e instanceof Error && e.name === 'TimeoutError') ? 408 : 503
      if (!res.destroyed) res.end(JSON.stringify({ error:res.statusCode }))
    } finally {
      clearTimeout(timer)
      try { observe({ total:performance.now()-started, status:res.statusCode }) } catch { /* metrics are best effort */ }
    }
  })
  return server
}
