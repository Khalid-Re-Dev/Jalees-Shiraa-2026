import { allowedLocalPrompt } from '../../src/lib/jalees/local-assistant.ts'
import Fastify from 'fastify'
import { createHash, timingSafeEqual } from 'node:crypto'
import { pathToFileURL } from 'node:url'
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
type Options = { index: ReturnType<typeof loadIndex>; token:string; provider:Provider; lesson:string; mentor:string; exerciseId?:string; fixedPrompts?:boolean;
  perMinute?:number; metrics?: (sample:Record<string,number|string|boolean|null>)=>void }

export function createInternalPipeline(options: Pick<Options,'index'|'provider'|'perMinute'|'metrics'>, profile:'standard'|'local-trial'='standard') {
  if(profile==='local-trial' && !options.index.syntheticOnly) throw Error('Local trial requires synthetic knowledge')
  return createPipeline({...options, timeout:profile==='local-trial'?25000:4500, policy:({principal}) => ({allow:principal === 'internal-tester'}),
    inputBudget:16384,inputTokens:4096,outputBudget:512,outputBytes:4096,
    countTokens:text => Buffer.byteLength(text,'utf8')})
}

export function internalApp(options: Options) {
  if (!/^[\x21-\x7e]{32,256}$/.test(options.token)) throw Error('Internal bearer must contain 32–256 printable characters')
  const expected = hash(options.token)
  const app = Fastify({logger:false,bodyLimit:16384,requestTimeout:6000,connectionTimeout:8000,
    ajv:{customOptions:{removeAdditional:false,coerceTypes:false}}})
  const principal = 'internal-tester'
  const handle = createInternalPipeline(options)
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
    reply.code(status).send(err instanceof Failure && err.diagnostic ? {kind,diagnostic:err.diagnostic} : {kind})
  })
  for (const mode of ['general','majlis'] as const) {
    const state = session(principal,options.lesson,0,{mode,domain:'literature',mentor:mode === 'majlis' ? options.mentor : ''},mode === 'majlis' ? options.exerciseId : undefined)
    const kinds = ['status','insufficient_knowledge',...(mode === 'general' ? ['explanation','clarification'] : ['hint','feedback','question','guidance'])]
    const response = {type:'object',required:['kind','text','stage','revision'],additionalProperties:false,
      properties:{kind:{type:'string',enum:kinds},text:{type:'string'},stage:{type:'integer'},revision:{type:'integer'},
        hintLevel:{type:'integer'},source:{type:'string'},quote:{type:'string'}}}
    app.post<{Body:Turn}>('/internal/ai/'+mode,{schema:{body:requestSchema,response:{200:response}}},async(req,reply) => {
      if(options.fixedPrompts && req.body.op==='message' && !allowedLocalPrompt(req.body.text)) throw new Failure(403)
      const controller = new AbortController()
      const cancel = () => controller.abort(new Failure(408))
      reply.raw.once('close',cancel)
      try { return await handle({principal,state,request:req.body,signal:controller.signal}) }
      finally { reply.raw.off('close',cancel) }
    })
  }
  return app
}

export function fromEnvironment(env:NodeJS.ProcessEnv, metrics?:Options['metrics']) {
  if (env.AI_INTERNAL_TEST !== 'true' || env.NODE_ENV === 'production' || !env.AI_INTERNAL_TOKEN || !env.AI_INDEX)
    throw Error('Internal test access is disabled or incomplete')
  const index = loadIndex(env.AI_INDEX)
  if (env.AI_PROVIDER === 'groq' && !index.syntheticOnly) throw Error('Live testing requires synthetic knowledge')
  let attempted = 0
  let failed = 0
  const report: NonNullable<Options['metrics']> = sample => {
    attempted += Number(sample.generationTurns)
    failed += Number(sample.failedGenerationTurns)
    const completeUsage = Number(sample.calls) > 0 && sample.calls === sample.usageReports
    const event = {outcome:sample.outcome, validationReason:sample.validationReason, completionsAttempted:sample.calls, completionsReturned:sample.completionsReturned, providerWaitMs:sample.provider,
      pipelineMs:sample.total, estimatedInput:sample.inputTokenEstimate, estimatedVisibleOutput:sample.outputTokenEstimate,
      reportedInput:sample.usageReports ? sample.billedInput : null, reportedOutput:sample.usageReports ? sample.billedOutput : null,
      usageReports:sample.usageReports, completeUsage, generationTurns:attempted, failedGenerationTurns:failed,
      failedGenerationRate:attempted ? failed/attempted : null}
    if (metrics) metrics(event)
    else console.info(JSON.stringify(event))
  }
  const app = internalApp({index,fixedPrompts:true,metrics:report,provider:configuredProvider(env),token:env.AI_INTERNAL_TOKEN,
    lesson:env.AI_LESSON ?? 'sample',mentor:env.AI_MENTOR ?? 'al-jurjani'})
  app.addHook('onResponse',async (_request,reply) => {
    const event = {httpMs:reply.elapsedTime,status:reply.statusCode}
    if (metrics) metrics(event)
    else console.info(JSON.stringify(event))
  })
  return app
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await fromEnvironment(process.env).listen({host:'127.0.0.1',port:3101})
}
