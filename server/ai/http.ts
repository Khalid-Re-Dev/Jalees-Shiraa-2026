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

// Create once per service. Node fetch pools connections per origin.
// Disable automatic application retries to bound cost after ambiguous delivery.
export function chatProvider({ endpoint, model, apiKey }: {endpoint:string;model:string;apiKey:string}): Provider {
  if (new URL(endpoint).protocol !== 'https:' || !model || !apiKey) throw Error('Invalid provider config')
  return async (messages, maxTokens, signal) => {
    const response = await fetch(endpoint, { method:'POST', redirect:'error', signal,
      headers:{ authorization:'Bearer ' + apiKey, 'content-type':'application/json' },
      body:JSON.stringify({ model, messages, max_completion_tokens:maxTokens, stream:false,
        response_format:{ type:'json_object' } }) })
    if (!response.ok) {
      await response.body?.cancel()
      throw new Failure(response.status === 429 ? 429 : 503)
    }
    if (!response.body) throw new Failure(503)
    let parsed: unknown
    try {
      parsed = JSON.parse(await readLimited(Readable.fromWeb(response.body as ReadableStream<Uint8Array>), 65536))
    } catch { throw new Failure(422) }
    const choice = object(parsed) && Array.isArray(parsed.choices) ? parsed.choices[0] : null
    if (!object(parsed) || !object(choice) || choice.finish_reason !== 'stop' ||
        !object(choice.message) || typeof choice.message.content !== 'string') throw new Failure(422)
    const reported = parsed.usage
    const usage = object(reported) && typeof reported.prompt_tokens === 'number' && typeof reported.completion_tokens === 'number'
      ? {prompt_tokens:reported.prompt_tokens,completion_tokens:reported.completion_tokens} : undefined
    return {content:choice.message.content,usage}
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
