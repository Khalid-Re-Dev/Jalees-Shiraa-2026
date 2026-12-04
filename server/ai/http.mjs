import { createServer } from 'node:http'
import { Failure } from './pipeline.mjs'

async function readLimited(stream, limit) {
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
export function chatProvider({ endpoint, model, apiKey }) {
  if (new URL(endpoint).protocol !== 'https:' || !model || !apiKey) throw Error('Invalid provider config')
  return async (messages, maxTokens, signal) => {
    const response = await fetch(endpoint, { method:'POST', redirect:'error', signal,
      headers:{ authorization:'Bearer ' + apiKey, 'content-type':'application/json' },
      body:JSON.stringify({ model, messages, max_tokens:maxTokens, stream:false,
        response_format:{ type:'json_object' } }) })
    if (!response.ok) {
      await response.body?.cancel()
      throw new Failure(503)
    }
    const parsed = JSON.parse(await readLimited(response.body, 65536))
    if (parsed.choices?.[0]?.finish_reason !== 'stop') throw new Failure(422)
    return { content:parsed.choices[0].message.content, usage:parsed.usage }
  }
}

// resolve receives a bearer credential and must resolve both identity and session server-side.
export function createAiServer({ resolve, handle, observe = () => {}, timeout = 6000 }) {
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
      catch (e) { throw new Failure(e.status ?? 400) }
      const reply = await handle({ ...identity, request, signal:controller.signal })
      res.end(JSON.stringify(reply))
    } catch (e) {
      res.statusCode = e instanceof Failure ? e.status : controller.signal.aborted || e.name === 'TimeoutError' ? 408 : 503
      if (!res.destroyed) res.end(JSON.stringify({ error:res.statusCode }))
    } finally {
      clearTimeout(timer)
      try { observe({ total:performance.now()-started, status:res.statusCode }) } catch { /* metrics are best effort */ }
    }
  })
  return server
}
