import { createPublicKey, randomBytes, verify } from 'node:crypto'
import type { KeyObject } from 'node:crypto'
import { createLivePreviewRuntime } from './live-preview.ts'
import type { LivePreviewRuntime } from './live-preview.ts'
import { modelId,chatProvider } from './http.ts'
import type { Provider } from './dialogue.ts'
import type { CompletionTransport } from './provider-adapter.ts'
import { Failure } from './pipeline.ts'
import { readStagingNetworkConfig } from './staging-config.ts'

const maxWindow=30*60*1000
export type HostedProfile='fixed'|'open-education'
const purposes={fixed:'jalees-hosted-synthetic-v1','open-education':'jalees-hosted-open-education-v1'} as const
const endpoint='https://api.groq.com/openai/v1/chat/completions'
// Fixed diagnostic codes only. Never include environment values, keys or upstream messages.
export class HostedStartupFailure extends Error {
  readonly code:'deployment_mode'|'live_flag'|'provider'|'live_disabled'|'adult_scope'|'model'|'unsafe_runtime'|'render_identity'|'isolated_environment'|'profile'|'network_settings'|'api_key_format'|'public_key_format'|'public_key_type'|'compile'|'static_gateway'|'listener'|'temporary_directory'
  constructor(code:HostedStartupFailure['code']){
    super('Invalid hosted live preview configuration')
    this.code=code
  }
}
export function readHostedLiveConfig(env:NodeJS.ProcessEnv){
  const invalid=(code:HostedStartupFailure['code']):never=>{throw new HostedStartupFailure(code)}
  if(env.JALEES_DEPLOYMENT_MODE!=='staging')return invalid('deployment_mode')
  if(env.JALEES_HOSTED_LIVE_PREVIEW!=='true')return invalid('live_flag')
  if(env.AI_PROVIDER!=='groq')return invalid('provider')
  if(env.AI_LIVE!=='true')return invalid('live_disabled')
  if(env.AI_ADULT_SYNTHETIC_TEST!=='true')return invalid('adult_scope')
  if(env.GROQ_MODEL!==modelId)return invalid('model')
  if(env.CI||env.NODE_ENV==='test'||env.NODE_TLS_REJECT_UNAUTHORIZED==='0')return invalid('unsafe_runtime')
  if(env.RENDER!=='true'||!/^srv-[a-z0-9]+$/.test(env.RENDER_SERVICE_ID??'')||!env.RENDER_EXTERNAL_URL)return invalid('render_identity')
  if(Object.keys(env).some(k=>!!env[k]&&/^(?:AI_LOCAL_|AI_INTERNAL_|AI_INDEX$|JALEES_(?:LIVE_PREVIEW|IDENTITY|CHECKPOINT|SUPABASE|TEST_SUBJECTS)|(?:NEXT_PUBLIC_)?SUPABASE|DATABASE_URL)/.test(k)))return invalid('isolated_environment')
  const profile=env.JALEES_HOSTED_LIVE_PROFILE??'fixed'
  if(profile!=='fixed'&&profile!=='open-education')return invalid('profile')
  let base:ReturnType<typeof readStagingNetworkConfig>
  try{base=readStagingNetworkConfig(env)}catch{return invalid('network_settings')}
  const key=env.GROQ_API_KEY??'',encoded=env.JALEES_HOSTED_LIVE_PUBLIC_KEY??''
  if(!/^gsk_[A-Za-z0-9_-]{20,200}$/.test(key))return invalid('api_key_format')
  if(!/^[A-Za-z0-9_-]{50,100}$/.test(encoded))return invalid('public_key_format')
  const bytes=Buffer.from(encoded,'base64url')
  if(bytes.toString('base64url')!==encoded)return invalid('public_key_format')
  let publicKey:KeyObject
  try{publicKey=createPublicKey({key:bytes,format:'der',type:'spki'})}catch{return invalid('public_key_format')}
  if(publicKey.asymmetricKeyType!=='ed25519')return invalid('public_key_type')
  return {base,serviceId:env.RENDER_SERVICE_ID!,publicKey,key,profile:profile as HostedProfile}
}
export type HostedLiveGate=ReturnType<typeof createHostedLiveGate>
/** A fresh process generates a fresh challenge. One signed grant, one owner, one boot.
 * Restart does not renew any prior authorization. No external persistence is needed.
 */
export function createHostedLiveGate({origin,serviceId,publicKey,transport,clock=Date.now,profile='fixed'}:{
  origin:string;serviceId:string;publicKey:KeyObject;transport:Provider;clock?:()=>number;profile?:HostedProfile
}){
  if(!Object.hasOwn(purposes,profile)||publicKey.type!=='public'||publicKey.asymmetricKeyType!=='ed25519'||!/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(origin)||
    !/^srv-[a-z0-9]+$/.test(serviceId))throw Error('Invalid hosted live gate')
  const boot=randomBytes(32).toString('hex')
  let consumed=false,owner:string|undefined,runtime:LivePreviewRuntime|undefined
  function challenge(subject:string){
    if(consumed||!/^[a-f0-9-]{36}$/.test(subject))throw new Failure(403)
    return {purpose:purposes[profile],origin,serviceId,boot,owner:subject,model:modelId}
  }
  function activate(subject:string,token:string){
    const expected=challenge(subject)
    if(token.length>2048||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))throw new Failure(403)
    const [payload,signature]=token.split('.')
    const bytes=Buffer.from(payload,'base64url'),sig=Buffer.from(signature,'base64url')
    if(bytes.toString('base64url')!==payload||sig.length!==64||sig.toString('base64url')!==signature||
       !verify(null,bytes,publicKey,sig))throw new Failure(403)
    let value:unknown
    try{value=JSON.parse(bytes.toString('utf8'))}catch{throw new Failure(403)}
    if(!value||typeof value!=='object'||Array.isArray(value))throw new Failure(403)
    const grant=value as Record<string,unknown>
    if(Object.keys(grant).sort().join()!==[...Object.keys(expected),'approvalId','requests','expiresAt'].sort().join()||
       Object.entries(expected).some(([key,v])=>grant[key]!==v)||
       typeof grant.approvalId!=='string'||!/^\w{32,80}$/.test(grant.approvalId)||
       typeof grant.requests!=='number'||!Number.isSafeInteger(grant.requests)||grant.requests<1||grant.requests>10||
       typeof grant.expiresAt!=='number'||!Number.isSafeInteger(grant.expiresAt)||grant.expiresAt<=clock()||grant.expiresAt-clock()>maxWindow)throw new Failure(403)
    // No await between validation, one-shot consumption, and construction.
    consumed=true;owner=subject
    runtime=createLivePreviewRuntime(transport,grant.requests,grant.expiresAt,clock)
    return runtime.status()
  }
  function active(subject:string){return !!runtime&&owner===subject}
  function assertActive(subject:string){if(!active(subject))throw new Failure(403);return runtime!}
  const provider:Provider=(messages,maxTokens,signal)=>{
    if(!runtime)throw new Failure(403)
    return runtime.provider(messages,maxTokens,signal)
  }
  const assessment:CompletionTransport=request=>provider(request.messages.map(m=>({...m})),request.maxTokens,request.signal)
  return {origin,profile,challenge,activate,active,assertActive,provider,assessment,canLogin:()=>!consumed,
    status:()=>runtime?.status()??{remaining:0,stopped:true},
    revoke:(subject:string)=>{if(active(subject)){runtime?.close();runtime=undefined}},
    stop:()=>runtime?.stop(),close:()=>{consumed=true;runtime?.close();runtime=undefined}}
}
export function hostedLiveGate(config:ReturnType<typeof readHostedLiveConfig>){
  return createHostedLiveGate({origin:config.base.origin,serviceId:config.serviceId,publicKey:config.publicKey,profile:config.profile,
    transport:chatProvider({endpoint,model:modelId,apiKey:config.key})})
}
