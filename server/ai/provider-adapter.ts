import type { Provider } from './dialogue.ts'
import { Failure } from './pipeline.ts'
import type { Diagnostic } from './pipeline.ts'
import { cost } from './retrieval.ts'

/** Transport-neutral completion boundary. No endpoint, credentials, environment or network access. */
export type CompletionRequest = Readonly<{
  messages: ReadonlyArray<Readonly<{role:'system'|'user';content:string}>>
  maxTokens: number
  signal: AbortSignal
}>
export type CompletionTransport = (request:CompletionRequest)=>Promise<unknown>
type Usage={prompt_tokens:number;completion_tokens:number}
type Limits=Readonly<{timeoutMs:number;inputBytes:number;outputBytes:number;maxTokens:number}>
const defaults:Limits={timeoutMs:3000,inputBytes:16384,outputBytes:4096,maxTokens:512}
const record=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const exact=(v:unknown,keys:string[]):v is Record<string,unknown>=>record(v)&&Object.keys(v).sort().join('|')===keys.sort().join('|')
function readUsage(v:unknown):Usage|undefined{
  if(!exact(v,['prompt_tokens','completion_tokens'])||
     typeof v.prompt_tokens!=='number'||typeof v.completion_tokens!=='number'||
     ![v.prompt_tokens,v.completion_tokens].every(n=>Number.isSafeInteger(n)&&n>=0))return undefined
  return {prompt_tokens:v.prompt_tokens,completion_tokens:v.completion_tokens}
}
const statuses:Record<Diagnostic,number>={
  authentication_failure:503,model_unavailable:503,provider_rate_limit:429,invalid_provider_request:503,
  timeout:408,network_failure:503,invalid_generation:422,provider_failure:503,cancelled:408
}
function sanitized(error:unknown){
  if(error instanceof Failure&&error.diagnostic&&Object.hasOwn(statuses,error.diagnostic))
    return new Failure(statuses[error.diagnostic],error.diagnostic,readUsage(error.usage))
  return new Failure(503,'provider_failure')
}
function cancelled(signal:AbortSignal){
  return new Failure(408,signal.reason instanceof Error&&signal.reason.name==='TimeoutError'?'timeout':'cancelled')
}

/**
 * Wrap an explicitly injected transport. The host remains responsible for authorization,
 * synthetic-only inputs in QA, provider selection, quotas across calls, and educational validation.
 * This wrapper alone does not certify an injected transport as offline or an output as truthful.
 */
export function createProviderAdapter(transport:CompletionTransport,limits:Partial<Limits>={}):Provider{
  return boundedProviderAdapter(transport,limits,4500)
}

/** Explicitly isolated synthetic QA profile; never selected from runtime environment. */
export function createLocalTrialAdapter(transport:CompletionTransport,limits:Partial<Limits>={}):Provider{
  return boundedProviderAdapter(transport,limits,10000)
}

function boundedProviderAdapter(transport:CompletionTransport,limits:Partial<Limits>,maxTimeout:number):Provider{
  const config={...defaults,...limits}
  if(typeof transport!=='function'||Object.keys(config).length!==4||
     ![config.timeoutMs,config.inputBytes,config.outputBytes,config.maxTokens].every(n=>Number.isSafeInteger(n)&&n>0)||
     config.timeoutMs>maxTimeout||config.inputBytes>16384||config.outputBytes>4096||config.maxTokens>512)
    throw Error('Invalid completion boundary limits')
  return async(messages,maxTokens,parent)=>{
    if(parent.aborted)throw cancelled(parent)
    if(!Array.isArray(messages)||messages.length!==2||
       !messages.every((m,i)=>exact(m,['role','content'])&&m.role===(i===0?'system':'user')&&typeof m.content==='string'&&m.content.trim())||
       !Number.isSafeInteger(maxTokens)||maxTokens<1||maxTokens>config.maxTokens)
      throw new Failure(503,'invalid_provider_request')
    if(cost(JSON.stringify(messages))>config.inputBytes)throw new Failure(413)
    const safeMessages=messages.map(m=>Object.freeze({role:m.role as 'system'|'user',content:m.content}))
    const timer=AbortSignal.timeout(config.timeoutMs)
    const signal=AbortSignal.any([parent,timer])
    const request=Object.freeze({messages:Object.freeze(safeMessages),maxTokens,signal})
    let stop:()=>void=()=>{}
    const abort=new Promise<never>((_,reject)=>{
      stop=()=>reject(cancelled(signal))
      signal.addEventListener('abort',stop,{once:true})
    })
    let result:unknown
    try{
      signal.throwIfAborted()
      // Exactly one attempt. No retry or fallback provider. Late resolution cannot be published.
      result=await Promise.race([Promise.resolve().then(()=>{signal.throwIfAborted();return transport(request)}),abort])
      if(signal.aborted)throw cancelled(signal)
    }catch(error){
      if(signal.aborted)throw cancelled(signal)
      throw sanitized(error)
    }finally{signal.removeEventListener('abort',stop)}
    if(!record(result)||!(exact(result,['content'])||exact(result,['content','usage']))||
       typeof result.content!=='string'||!result.content.trim()||cost(result.content)>config.outputBytes)
      throw new Failure(422,'invalid_generation',record(result)?readUsage(result.usage):undefined)
    const usage=readUsage(result.usage)
    if(Object.hasOwn(result,'usage')&&result.usage!==undefined&&!usage)throw new Failure(422,'invalid_generation')
    // The existing pipeline parses JSON and validates educational evidence. No semantic claim here.
    return usage?{content:result.content,usage}:{content:result.content}
  }
}
