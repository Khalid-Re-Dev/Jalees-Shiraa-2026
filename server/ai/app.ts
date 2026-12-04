import Fastify from 'fastify'
import { createHash, timingSafeEqual } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import tokenizer from 'llama3-tokenizer-js'
import { createPipeline, Failure, session } from './pipeline.ts'
import { loadIndex } from './retrieval.ts'
import { configuredProvider } from './providers.ts'
import type { Provider, Turn } from './dialogue.ts'

const requestSchema = {
  type:'object', additionalProperties:false, required:['id','op','revision','text'],
  properties:{id:{type:'string',pattern:'^[a-zA-Z0-9_-]{1,80}$'},op:{enum:['status','message']},
    revision:{type:'integer',minimum:0},text:{type:'string',maxLength:4096}}
}
const hash = (text:string) => createHash('sha256').update(text).digest()
type Options = { index: ReturnType<typeof loadIndex>; token:string; provider:Provider; lesson:string; mentor:string;
  perMinute?:number; metrics?: (sample:Record<string,number|string|boolean|null>)=>void }

export function internalApp(options: Options) {
  if (!/^[\x21-\x7e]{32,256}$/.test(options.token)) throw Error('Internal bearer must contain 32–256 printable characters')
  // Materialize the tokenizer tables before accepting the first request.
  tokenizer.encode('جليس',{bos:false,eos:false})
  const expected = hash(options.token)
  const app = Fastify({logger:false,bodyLimit:16384,requestTimeout:6000,connectionTimeout:8000,
    ajv:{customOptions:{removeAdditional:false,coerceTypes:false}}})
  const principal = 'internal-tester'
  const handle = createPipeline({...options, policy:({principal:caller}) => ({allow:caller === principal}),
    inputBudget:16384,inputTokens:4096,outputBudget:512,outputBytes:4096,
    countTokens:text => tokenizer.encode(text,{bos:false,eos:false}).length})
  app.addHook('onRequest',async (req,reply) => {
    reply.header('cache-control','private, no-store')
    const token = /^Bearer ([!-~]{32,256})$/.exec(req.headers.authorization ?? '')?.[1]
    if (!token || !timingSafeEqual(expected,hash(token))) throw new Failure(403)
  })
  app.setErrorHandler((err,req,reply) => {
    const status = err instanceof Failure ? err.status : err instanceof Error && err.name === 'TimeoutError' ? 408 :
      err && typeof err === 'object' && 'statusCode' in err && typeof err.statusCode === 'number' ? err.statusCode : 503
    const kind = status === 429 ? 'quota_exhausted' : status === 502 ? 'invalid_generation' :
      status >= 500 ? 'provider_failure' : status === 408 ? 'timeout' : 'rejected'
    reply.code(status).send({kind})
  })
  for (const mode of ['general','majlis'] as const) {
    const state = session(principal,options.lesson,0,{mode,domain:'literature',mentor:mode === 'majlis' ? options.mentor : ''})
    const kinds = ['status','insufficient_knowledge',...(mode === 'general' ? ['explanation'] : ['hint','feedback','question','guidance'])]
    const response = {type:'object',required:['kind','text','stage','revision'],additionalProperties:false,
      properties:{kind:{type:'string',enum:kinds},text:{type:'string'},stage:{type:'integer'},revision:{type:'integer'},
        hintLevel:{type:'integer'},source:{type:'string'},quote:{type:'string'}}}
    app.post<{Body:Turn}>('/internal/ai/'+mode,{schema:{body:requestSchema,response:{200:response}}},async(req,reply) => {
      const controller = new AbortController()
      const cancel = () => controller.abort(new Failure(408))
      reply.raw.once('close',cancel)
      try { return await handle({principal,state,request:req.body,signal:controller.signal}) }
      finally { reply.raw.off('close',cancel) }
    })
  }
  return app
}

export function fromEnvironment(env:NodeJS.ProcessEnv) {
  if (env.AI_INTERNAL_TEST !== 'true' || env.NODE_ENV === 'production' || !env.AI_INTERNAL_TOKEN || !env.AI_INDEX)
    throw Error('Internal test access is disabled or incomplete')
  return internalApp({index:loadIndex(env.AI_INDEX),provider:configuredProvider(env),token:env.AI_INTERNAL_TOKEN,
    lesson:env.AI_LESSON ?? 'sample',mentor:env.AI_MENTOR ?? 'al-jurjani'})
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await fromEnvironment(process.env).listen({host:'127.0.0.1',port:3101})
}
