import { Buffer } from 'node:buffer'

export class IdentityFailure extends Error {
  status: number
  constructor(status:number) { super('Identity verification failed'); this.status=status }
}

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const record=(v:unknown):Record<string,unknown>=>{
  if(!v || typeof v!=='object' || Array.isArray(v))throw new IdentityFailure(403)
  return v as Record<string,unknown>
}
export type Identity={subject:string;sessionId:string;expiresAt:number}
export type IdentityGrant={identity:Identity;token:string}
type Settings={origin:string;publishableKey:string;allowedSubjects:ReadonlySet<string>}

/** Opt-in only. No service-role key, user metadata, or browser-side credential storage. */
export function readIdentityConfig(env:NodeJS.ProcessEnv):Settings|undefined {
  const mode=env.JALEES_IDENTITY_MODE
  if(mode===undefined || mode==='off'){
    if(env.JALEES_SUPABASE_URL || env.JALEES_SUPABASE_PUBLISHABLE_KEY || env.JALEES_TEST_SUBJECTS)throw Error('Identity configuration requires explicit mode')
    return undefined
  }
  const origin=env.JALEES_SUPABASE_URL??'',key=env.JALEES_SUPABASE_PUBLISHABLE_KEY??''
  const subjects=(env.JALEES_TEST_SUBJECTS??'').split(',')
  if(mode!=='supabase-test' || env.JALEES_DEPLOYMENT_MODE!=='staging' ||
    env.AI_PROVIDER!=='mock' || env.AI_LIVE!=='false' || env.AI_ADULT_SYNTHETIC_TEST!=='true' ||
    !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(origin) ||
    !/^sb_publishable_[A-Za-z0-9_-]{20,200}$/.test(key) ||
    subjects.length>8 || subjects.some(s=>!uuid.test(s)) ||
    env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY ||
    env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY || env.NEXT_PUBLIC_SUPABASE_SECRET_KEY)
      throw Error('Invalid synthetic identity configuration')
  return {origin,publishableKey:key,allowedSubjects:new Set(subjects.map(s=>s.toLowerCase()))}
}

export function createIdentityProvider(settings:Settings,transport:typeof fetch=fetch,clock:()=>number=Date.now){
  const issuer=settings.origin+'/auth/v1'
  async function call(path:string,init:RequestInit={},base=issuer){
    let response:Response
    try{
      response=await transport(base+path,{...init,redirect:'error',cache:'no-store',
        signal:AbortSignal.timeout(5000),headers:{apikey:settings.publishableKey,...init.headers}})
    }catch{throw new IdentityFailure(503)}
    if(!response.ok)throw new IdentityFailure(response.status===429?429:response.status>=500?503:403)
    return response
  }
  async function json(path:string,init:RequestInit={}):Promise<Record<string,unknown>>{
    const response=await call(path,init)
    try{return record(await response.json())}catch{throw new IdentityFailure(503)}
  }
  async function verify(token:string):Promise<Identity>{
    if(typeof token!=='string' || token.length>8192 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))throw new IdentityFailure(403)
    let claims:Record<string,unknown>
    try{claims=record(JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8')))}catch{throw new IdentityFailure(403)}
    // Parsed claims are untrusted until the configured Auth server validates the same token.
    if(claims.iss!==issuer || claims.aud!=='authenticated' || claims.role!=='authenticated' ||
      claims.is_anonymous!==false || typeof claims.sub!=='string' || !uuid.test(claims.sub) ||
      typeof claims.session_id!=='string' || !uuid.test(claims.session_id) ||
      typeof claims.exp!=='number' || !Number.isSafeInteger(claims.exp) || claims.exp*1000<=clock() ||
      !settings.allowedSubjects.has(claims.sub.toLowerCase()))throw new IdentityFailure(403)
    const user=await json('/user',{headers:{Authorization:'Bearer '+token}})
    if(user.id!==claims.sub || user.is_anonymous!==false || user.role!=='authenticated' ||
      claims.exp*1000<=clock())throw new IdentityFailure(403)
    // Validate the live session, not just the signature. The invoker RPC
    // accepts no caller-selected owner or session and uses this exact JWT.
    const activeResponse=await call('/rpc/jalees_auth_session_active',{
      method:'POST',headers:{Authorization:'Bearer '+token,'content-type':'application/json'},body:'{}'
    },settings.origin+'/rest/v1')
    let active:unknown
    try{active=await activeResponse.json()}catch{throw new IdentityFailure(503)}
    if(active!==true || claims.exp*1000<=clock())throw new IdentityFailure(403)
    return {subject:claims.sub,sessionId:claims.session_id,expiresAt:claims.exp*1000}
  }
  async function login(email:string,password:string):Promise<IdentityGrant>{
    if(typeof email!=='string' || typeof password!=='string' || email.length>254 ||
       !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length<8 || password.length>256)throw new IdentityFailure(403)
    const result=await json('/token?grant_type=password',{method:'POST',
      headers:{'content-type':'application/json'},body:JSON.stringify({email,password})})
    if(typeof result.access_token!=='string')throw new IdentityFailure(503)
    const identity=await verify(result.access_token)
    // Refresh token deliberately discarded; operator signs in again after expiry.
    return {identity,token:result.access_token}
  }
  async function logout(token:string):Promise<void>{
    await call('/logout?scope=local',{method:'POST',headers:{Authorization:'Bearer '+token}})
  }
  return {login,verify,logout}
}
export type IdentityProvider=ReturnType<typeof createIdentityProvider>
