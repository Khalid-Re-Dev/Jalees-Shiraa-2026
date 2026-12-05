import test from 'node:test'
import assert from 'node:assert/strict'
import { readIdentityConfig, createIdentityProvider, IdentityFailure } from '../server/ai/identity.ts'

const origin='https://abcdefghijklmnopqrst.supabase.co'
const subject='00000000-0000-4000-8000-000000000061'
const other='00000000-0000-4000-8000-000000000062'
const sessionId='00000000-0000-4000-8000-000000000063'
const now=1800000000000
const env={JALEES_IDENTITY_MODE:'supabase-test',JALEES_DEPLOYMENT_MODE:'staging',
  AI_PROVIDER:'mock',AI_LIVE:'false',AI_ADULT_SYNTHETIC_TEST:'true',
  JALEES_SUPABASE_URL:origin,JALEES_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_'+'x'.repeat(32),
  JALEES_TEST_SUBJECTS:subject}
const settings=readIdentityConfig(env)
const token=(changes={})=>Buffer.from('{"alg":"ES256"}').toString('base64url')+'.'+
  Buffer.from(JSON.stringify({iss:origin+'/auth/v1',aud:'authenticated',role:'authenticated',
    sub:subject,session_id:sessionId,exp:now/1000+600,is_anonymous:false,...changes})).toString('base64url')+'.synthetic'
const user={id:subject,role:'authenticated',is_anonymous:false}
const response=(value,status=200)=>Response.json(value,{status})
const failure=status=>error=>error instanceof IdentityFailure && error.status===status

test('identity is opt-in and rejects live, non-staging, malformed and privileged configuration',()=>{
  assert.equal(readIdentityConfig({}),undefined)
  assert.ok(settings.allowedSubjects.has(subject))
  for(const overrides of [
    {JALEES_IDENTITY_MODE:'live'},{AI_PROVIDER:'groq'},{AI_LIVE:'true'},
    {JALEES_DEPLOYMENT_MODE:'production'},{AI_ADULT_SYNTHETIC_TEST:'false'},
    {JALEES_SUPABASE_URL:origin+'/path'},{JALEES_SUPABASE_URL:'https://example.org'},
    {JALEES_SUPABASE_PUBLISHABLE_KEY:'sb_secret_unsafe'},{JALEES_TEST_SUBJECTS:''},
    {SUPABASE_SERVICE_ROLE_KEY:'unsafe'},{NEXT_PUBLIC_SUPABASE_SECRET_KEY:'unsafe'},
    {JALEES_IDENTITY_MODE:'off'}
  ]) assert.throws(()=>readIdentityConfig({...env,...overrides}))
})
test('password login validates the same access token remotely and discards refresh and user metadata',async()=>{
  const value=token(),calls=[]
  const provider=createIdentityProvider(settings,async(url,init)=>{
    calls.push(url)
    assert.equal(init.redirect,'error')
    assert.equal(init.cache,'no-store')
    assert.equal(init.headers.apikey,env.JALEES_SUPABASE_PUBLISHABLE_KEY)
    if(url.endsWith('/token?grant_type=password')){
      assert.deepEqual(JSON.parse(init.body),{email:'synthetic@example.invalid',password:'synthetic-password'})
      return response({access_token:value,refresh_token:'never-return-this',user:{id:other}})
    }
    if(url===origin+'/rest/v1/rpc/jalees_auth_session_active'){
      assert.equal(init.headers.Authorization,'Bearer '+value)
      assert.equal(init.method,'POST')
      assert.equal(init.body,'{}')
      return response(true)
    }
    assert.equal(url,origin+'/auth/v1/user')
    assert.equal(init.headers.Authorization,'Bearer '+value)
    return response({...user,user_metadata:{role:'admin',owner_id:other}})
  },()=>now)
  const grant=await provider.login('synthetic@example.invalid','synthetic-password')
  assert.deepEqual(grant,{identity:{subject,sessionId,expiresAt:now+600000},token:value})
  assert.equal(calls.length,3)
  assert.ok(!JSON.stringify(grant).includes('never-return-this'))
})
test('malformed, expired, anonymous, wrong issuer, wrong role and nonallowlisted JWTs fail before network',async()=>{
  const provider=createIdentityProvider(settings,async()=>{assert.fail('unexpected network')},()=>now)
  for(const value of ['not-a-jwt',token({exp:now/1000}),token({iss:'https://foreign.example/auth/v1'}),
    token({aud:'anon'}),token({role:'service_role'}),token({is_anonymous:true}),
    token({is_anonymous:undefined}),token({sub:other}),token({session_id:'not-a-uuid'})])
    await assert.rejects(provider.verify(value),failure(403))
})
test('forged JWTs and mismatched or anonymous server users are denied',async()=>{
  for(const result of [response({},401),response({...user,id:other}),response({...user,is_anonymous:true}),
    response({...user,role:'service_role'})]){
    const provider=createIdentityProvider(settings,async()=>result,()=>now)
    await assert.rejects(provider.verify(token()),failure(403))
  }
})
test('outage, rate limit and malformed provider response fail closed; expiry is checked after network',async()=>{
  for(const [transport,status] of [[async()=>{throw Error('private details')},503],
    [async()=>response({},429),429],[async()=>response({},502),503],
    [async()=>new Response('invalid JSON'),503]]){
    const provider=createIdentityProvider(settings,transport,()=>now)
    await assert.rejects(provider.verify(token()),failure(status))
  }
  let clock=now
  const provider=createIdentityProvider(settings,async()=>{clock+=601000;return response(user)},()=>clock)
  await assert.rejects(provider.verify(token()),failure(403))
})
test('logout requests only current Supabase session and never global revocation',async()=>{
  const value=token()
  const provider=createIdentityProvider(settings,async(url,init)=>{
    assert.equal(url,origin+'/auth/v1/logout?scope=local')
    assert.equal(init.method,'POST')
    assert.equal(init.headers.Authorization,'Bearer '+value)
    return new Response(null,{status:204})
  },()=>now)
  await provider.logout(value)
})

test('live session RPC denies revoked identities and fails closed on outage',async()=>{
  for(const [rpc,status] of [[response(false),403],[response(null),403],[response({},403),403],[response({},503),503]]){
    const provider=createIdentityProvider(settings,async(url)=>url.endsWith('/user')?response(user):rpc,()=>now)
    await assert.rejects(provider.verify(token()),failure(status))
  }
})
test('identity rejects token expiration during live session RPC',async()=>{
  let clock=now
  const provider=createIdentityProvider(settings,async(url)=>{
    if(url.endsWith('/user'))return response(user)
    clock+=601000
    return response(true)
  },()=>clock)
  await assert.rejects(provider.verify(token()),failure(403))
})
