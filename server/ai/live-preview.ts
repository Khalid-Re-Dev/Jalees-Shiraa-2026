import { mkdir, open } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { createHash } from 'node:crypto'
import type { Provider } from './dialogue.ts'
import type { CompletionTransport } from './provider-adapter.ts'
import { createGroqTrialProvider } from './groq-trial.ts'
import { chatProvider, modelId } from './http.ts'
import { Failure } from './pipeline.ts'

const maxWindow=30*60*1000
const minuteLimit=8000
const maxTokensPerRun=46080
const endpoint='https://api.groq.com/openai/v1/chat/completions'

/** A separate, one-operator loopback activation. No cloud or account mode. */
export function readLivePreviewConfig(env:NodeJS.ProcessEnv,now=Date.now()){
  const invalid=()=>{throw Error('Protected live preview disabled or invalid')}
  if(env.JALEES_LIVE_PREVIEW!=='true'||env.JALEES_LIVE_PREVIEW_APPROVAL!=='adult-synthetic-approved'||
     env.AI_LOCAL_ASSISTANT!=='true'||env.AI_INTERNAL_TEST!=='true'||env.AI_ADULT_SYNTHETIC_TEST!=='true'||
     env.AI_PROVIDER!=='groq'||env.AI_LIVE!=='true'||env.GROQ_MODEL!==modelId||
     env.CI||env.RENDER||env.RENDER_EXTERNAL_URL||env.RENDER_SERVICE_ID||
     env.NODE_ENV==='production'||env.NODE_ENV==='test'||env.JALEES_DEPLOYMENT_MODE||
     env.AI_LOCAL_DYNAMIC_MOCK==='true'||env.AI_LOCAL_DELIVERY_PREVIEW==='true'||
     env.NODE_TLS_REJECT_UNAUTHORIZED==='0'||Object.keys(env).some(k=>/^(?:JALEES_(?:IDENTITY|CHECKPOINT|SUPABASE|TEST_SUBJECTS|STAGING)|(?:NEXT_PUBLIC_)?SUPABASE|DATABASE_URL)/.test(k)&&!!env[k]))return invalid()
  const key=env.GROQ_API_KEY??'',grantId=env.JALEES_LIVE_PREVIEW_GRANT??'',directory=env.JALEES_LIVE_PREVIEW_GRANT_DIR??''
  const raw=env.JALEES_LIVE_PREVIEW_MAX_REQUESTS??'',requests=Number(raw)
  const expiry=env.JALEES_LIVE_PREVIEW_EXPIRES??'',expiresAt=Date.parse(expiry)
  if(!/^gsk_[A-Za-z0-9_-]{20,200}$/.test(key)||!/^\w{32,80}$/.test(grantId)||
     !isAbsolute(directory)||!/^([1-9]|10)$/.test(raw)||!Number.isFinite(expiresAt)||
     expiresAt<=now||expiresAt-now>maxWindow)return invalid()
  return {key,grantId,directory,requests,expiresAt}
}

/** Claim once before listening. A failed startup still consumes the authorization.
 * Local operator-owned directory only. Not distributed storage or tamper-proof.
 */
export async function claimLivePreviewGrant(directory:string,grantId:string){
  if(!isAbsolute(directory)||!/^\w{32,80}$/.test(grantId))throw Error('Invalid local approval marker')
  await mkdir(directory,{recursive:true,mode:0o700})
  const name=createHash('sha256').update(grantId).digest('hex')+'.used'
  const marker=await open(join(directory,name),'wx',0o600)
  await marker.close()
}

export type LivePreviewRuntime=ReturnType<typeof createLivePreviewRuntime>
/** Trusted transport injection for offline tests. No retries or failover.
 * Reserve approximate input bytes plus completion budget before each call.
 * Reported usage is checked separately; this is not a provider quota guarantee.
 */
export function createLivePreviewRuntime(transport:Provider,requests:number,expiresAt:number,clock=Date.now){
  if(!Number.isSafeInteger(requests)||requests<1||requests>10||
     !Number.isFinite(expiresAt)||expiresAt<=clock()||expiresAt-clock()>maxWindow)throw Error('Invalid live preview budget')
  let stopped=false,attempts=0,total=0
  let window:{at:number;tokens:number}[]=[]
  const remaining=()=>Math.max(0,requests-attempts)
  const stop=()=>{stopped=true}
  const lifetime=new AbortController()
  const expiryTimer=setTimeout(()=>{stop();lifetime.abort(new Failure(408,'timeout'))},expiresAt-clock())
  expiryTimer.unref()
  const provider=createGroqTrialProvider(async(messages,maxTokens,parent)=>{
    const now=clock()
    if(stopped||now>=expiresAt||!remaining())throw new Failure(429,'provider_rate_limit')
    window=window.filter(x=>now-x.at<60000)
    const reserve=Buffer.byteLength(JSON.stringify(messages),'utf8')+128+maxTokens
    if(total+reserve>maxTokensPerRun||window.reduce((n,x)=>n+x.tokens,0)+reserve>minuteLimit){
      stop();throw new Failure(429,'provider_rate_limit')
    }
    attempts++;total+=reserve
    const entry={at:now,tokens:reserve};window.push(entry)
    const signal=AbortSignal.any([parent,lifetime.signal])
    try{
      const result=await transport(messages,maxTokens,signal)
      signal.throwIfAborted()
      const usage=result.usage
      if(!usage||!Number.isSafeInteger(usage.prompt_tokens)||usage.prompt_tokens<0||usage.prompt_tokens>4096||
         !Number.isSafeInteger(usage.completion_tokens)||usage.completion_tokens<0||usage.completion_tokens>maxTokens)throw new Failure(422,'invalid_generation')
      const actual=usage.prompt_tokens+usage.completion_tokens
      if(actual>reserve){stop();throw new Failure(422,'invalid_generation')}
      // Refuse non-object JSON before a second generation/review can be attempted.
      const parsed:unknown=JSON.parse(result.content)
      if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Failure(422,'invalid_generation')
      // Completed calls use returned usage. Unknown/failed calls retain reservation.
      total-=reserve-actual;entry.tokens=actual
      return result
    }catch(error){stop();throw error instanceof Failure?error:new Failure(422,'invalid_generation')}
  },requests)
  const bounded:Provider=async(messages,maxTokens,parent)=>{
    if(stopped||clock()>=expiresAt||!remaining())throw new Failure(429,'provider_rate_limit')
    try{return await provider(messages,maxTokens,AbortSignal.any([parent,lifetime.signal]))}
    catch(error){stop();throw error}
  }
  const assessment:CompletionTransport=request=>bounded(request.messages.map(m=>({...m})),request.maxTokens,request.signal)
  return {provider:bounded,assessment,expiresAt,signal:lifetime.signal,stop,
    status:()=>({remaining:remaining(),stopped:stopped||clock()>=expiresAt||!remaining()}),
    close:()=>{stop();clearTimeout(expiryTimer);lifetime.abort(new Failure(408,'cancelled'))}}
}

export async function prepareLivePreview(env:NodeJS.ProcessEnv){
  const config=readLivePreviewConfig(env)
  await claimLivePreviewGrant(config.directory,config.grantId)
  return createLivePreviewRuntime(chatProvider({endpoint,model:modelId,apiKey:config.key}),config.requests,config.expiresAt)
}
