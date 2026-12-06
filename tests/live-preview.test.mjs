import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp,mkdir,writeFile,rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile } from '../server/ai/compile.ts'
import { loadIndex } from '../server/ai/retrieval.ts'
import { createLivePreviewRuntime,readLivePreviewConfig,claimLivePreviewGrant,prepareLivePreview } from '../server/ai/live-preview.ts'
import { localAssistantApp,launchLocalAssistant } from '../server/ai/local-assistant.ts'
import { readStagingConfig } from '../server/ai/staging-config.ts'
import { syntheticConversationProvider } from '../server/ai/conversation.ts'
import { modelId } from '../server/ai/http.ts'
import { Failure } from '../server/ai/pipeline.ts'
import { decodeSession,localOrigin,localPrompts } from '../src/lib/jalees/local-assistant.ts'
import { syntheticGuidedExample } from '../src/lib/jalees/synthetic-demo.ts'

const messages=[{role:'system',content:'Synthetic test only'},{role:'user',content:'{}'}]
const usage={prompt_tokens:100,completion_tokens:10}
const signal=()=>new AbortController().signal
async function directory(t){const dir=await mkdtemp(join(tmpdir(),'jalees-live-preview-'));t.after(()=>rm(dir,{recursive:true,force:true}));return dir}
function env(dir,now=Date.now()){return {
  JALEES_LIVE_PREVIEW:'true',JALEES_LIVE_PREVIEW_APPROVAL:'adult-synthetic-approved',
  AI_LOCAL_ASSISTANT:'true',AI_INTERNAL_TEST:'true',AI_ADULT_SYNTHETIC_TEST:'true',
  AI_PROVIDER:'groq',AI_LIVE:'true',GROQ_MODEL:modelId,GROQ_API_KEY:'gsk_'+'x'.repeat(40),
  JALEES_LIVE_PREVIEW_GRANT:'a'.repeat(40),JALEES_LIVE_PREVIEW_GRANT_DIR:dir,
  JALEES_LIVE_PREVIEW_MAX_REQUESTS:'10',JALEES_LIVE_PREVIEW_EXPIRES:new Date(now+120000).toISOString()
}}
test('protected live preview denies cloud, accounts, persistence, unsafe TLS and incomplete authorization',async t=>{
  const dir=await directory(t),now=Date.now(),base=env(dir,now)
  t.mock.method(globalThis,'fetch',async()=>assert.fail('No network during configuration'))
  assert.equal(readLivePreviewConfig(base,now).requests,10)
  for(const patch of [{CI:'true'},{RENDER:'true'},{RENDER_EXTERNAL_URL:'https://example.onrender.com'},{NODE_ENV:'production'},
    {JALEES_DEPLOYMENT_MODE:'staging'},{JALEES_IDENTITY_MODE:'supabase-test'},{JALEES_CHECKPOINT_MODE:'postgres-test'},
    {DATABASE_URL:'test'},{SUPABASE_URL:'test'},{AI_LOCAL_DELIVERY_PREVIEW:'true'},{AI_LOCAL_DYNAMIC_MOCK:'true'},
    {NODE_TLS_REJECT_UNAUTHORIZED:'0'},{JALEES_LIVE_PREVIEW_APPROVAL:''},{GROQ_MODEL:'other'},
    {JALEES_LIVE_PREVIEW_MAX_REQUESTS:'11'},{JALEES_LIVE_PREVIEW_GRANT_DIR:'relative'},
    {JALEES_LIVE_PREVIEW_EXPIRES:new Date(now-1).toISOString()},
    {JALEES_LIVE_PREVIEW_EXPIRES:new Date(now+1800001).toISOString()}])
    assert.throws(()=>readLivePreviewConfig({...base,...patch},now))
  const legacy={...base};for(const key of Object.keys(legacy))if(key.startsWith('JALEES_LIVE_PREVIEW'))delete legacy[key]
  await assert.rejects(launchLocalAssistant(legacy),/fresh single-use approval/)
  assert.throws(()=>readStagingConfig(base))
  const staging={JALEES_DEPLOYMENT_MODE:'staging',AI_PROVIDER:'mock',AI_LIVE:'false',AI_ADULT_SYNTHETIC_TEST:'true',
    JALEES_STAGING_ORIGIN:'https://jalees-test.onrender.com',NEXT_PUBLIC_JALEES_STAGING_ORIGIN:'https://jalees-test.onrender.com',
    PORT:'10000',JALEES_STAGING_ACCESS_SECRET:'a'.repeat(64)}
  assert.doesNotThrow(()=>readStagingConfig(staging))
  assert.throws(()=>readStagingConfig({...staging,JALEES_LIVE_PREVIEW:'true'}))
})
test('approval marker is atomic and cannot be reused after restart in the same private directory',async t=>{
  const dir=await directory(t),grant='x'.repeat(32)
  const claims=await Promise.allSettled([claimLivePreviewGrant(dir,grant),claimLivePreviewGrant(dir,grant)])
  assert.equal(claims.filter(x=>x.status==='fulfilled').length,1)
  await assert.rejects(claimLivePreviewGrant(dir,grant))
  t.mock.method(globalThis,'fetch',async()=>assert.fail('No network during preparation'))
  const runtime=await prepareLivePreview(env(dir))
  runtime.close()
  await assert.rejects(prepareLivePreview(env(dir)))
})
test('runtime cap, rolling reservation, expiry and malformed output stop without fallback or retry',async t=>{
  let calls=0,now=Date.now()
  const transport=async()=>{calls++;return {content:'{}',usage}}
  const runtime=createLivePreviewRuntime(transport,2,now+120000,()=>now);t.after(runtime.close)
  await runtime.provider(messages,128,signal())
  await runtime.assessment({messages,maxTokens:128,signal:signal()})
  assert.deepEqual(runtime.status(),{remaining:0,stopped:true})
  await assert.rejects(runtime.provider(messages,128,signal()),e=>e.status===429)
  assert.equal(calls,2)
  const exp=createLivePreviewRuntime(transport,2,now+1000,()=>now);t.after(exp.close)
  now+=1001
  await assert.rejects(exp.provider(messages,128,signal()),e=>e.status===429)
  assert.equal(calls,2)
  for(const value of [{content:'not-json',usage},{content:'[]',usage},{content:'{}'},{content:'{}',usage:{prompt_tokens:4097,completion_tokens:1}}]){
    const bad=createLivePreviewRuntime(async()=>{calls++;return value},3,now+120000,()=>now);t.after(bad.close)
    await assert.rejects(bad.provider(messages,128,signal()))
    assert.equal(bad.status().stopped,true)
    await assert.rejects(bad.provider(messages,128,signal()),e=>e.status===429)
  }
  assert.equal(calls,6)
  const big=[{role:'system',content:'test'},{role:'user',content:'x'.repeat(3650)}]
  const limited=createLivePreviewRuntime(async()=>{calls++;return {content:'{}',usage:{prompt_tokens:3900,completion_tokens:0}}},4,now+120000,()=>now);t.after(limited.close)
  await limited.provider(big,512,signal())
  await assert.rejects(limited.provider(big,512,signal()),e=>e.status===429)
  assert.equal(calls,7)
})
test('upstream refusal, timeout/cancellation and concurrent calls fail closed',async t=>{
  for(const diagnostic of ['provider_rate_limit','authentication_failure','timeout']){
    let calls=0
    const runtime=createLivePreviewRuntime(async()=>{calls++;throw new Failure(diagnostic==='provider_rate_limit'?429:diagnostic==='timeout'?408:503,diagnostic)},3,Date.now()+120000);t.after(runtime.close)
    await assert.rejects(runtime.provider(messages,128,signal()))
    await assert.rejects(runtime.provider(messages,128,signal()))
    assert.equal(calls,1)
  }
  let entered,release,calls=0
  const started=new Promise(r=>{entered=r}),held=new Promise(r=>{release=r})
  const runtime=createLivePreviewRuntime(async()=>{calls++;entered();await held;return {content:'{}',usage}},3,Date.now()+120000);t.after(runtime.close)
  const first=runtime.provider(messages,128,signal())
  await started
  await assert.rejects(runtime.provider(messages,128,signal()))
  runtime.close()
  await assert.rejects(first)
  release()
  assert.equal(calls,1)
})
async function setup(t,runtime){
  const dir=await directory(t),root=join(dir,'out'),path=join(dir,'index.json')
  await compile(fileURLToPath(new URL('../knowledge/synthetic/pilot/',import.meta.url)),path)
  await mkdir(join(root,'assistant'),{recursive:true})
  await writeFile(join(root,'assistant','index.html'),'synthetic fixture')
  const {app,launchUrl}=await localAssistantApp({root,index:loadIndex(path),provider:runtime.provider,mode:'groq',livePreview:runtime})
  t.after(()=>app.close())
  const entry=new URL(launchUrl).pathname
  const req=(method,url,payload,cookie,origin=localOrigin)=>app.inject({method,url,headers:{host:new URL(localOrigin).host,origin,...(cookie?{cookie}:{})},...(payload===undefined?{}:{payload})})
  const res=await req('GET',entry)
  assert.equal(res.statusCode,303)
  const cookie=res.headers['set-cookie'].split(';')[0]
  return {req,cookie,entry}
}
test('same actual Groq transport contract reaches assistant and council via mocked fetch; no arbitrary text, replay spending or reauthorization',async t=>{
  const dir=await directory(t)
  let calls=0
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(url,'https://api.groq.com/openai/v1/chat/completions')
    assert.equal(init.redirect,'error')
    assert.equal(init.headers.authorization,'Bearer gsk_'+'x'.repeat(40))
    const body=JSON.parse(init.body)
    assert.equal(body.model,modelId)
    calls++
    const data=JSON.parse(body.messages[1].content)
    const result=data.binding?{content:JSON.stringify({binding:data.binding,exercise:data.exercise,stage:data.stage,level:data.level,evidence:data.evidence,verdict:'accept'})}:await syntheticConversationProvider(body.messages,body.max_completion_tokens,init.signal)
    return Response.json({choices:[{finish_reason:'stop',message:{content:result.content}}],usage})
  })
  const runtime=await prepareLivePreview(env(dir));t.after(runtime.close)
  const {req,cookie,entry}=await setup(t,runtime)
  assert.equal((await req('GET','/__jalees/status')).statusCode,403)
  const status=decodeSession((await req('GET','/__jalees/status',undefined,cookie)).json())
  assert.equal(status.mode,'protected-groq')
  assert.deepEqual(status.liveBudget,{remaining:10,stopped:false})
  const input={epoch:status.epoch,id:'first',revision:0,text:localPrompts[0]}
  assert.equal((await req('POST','/__jalees/message',{...input,text:'unapproved'},cookie)).statusCode,403)
  assert.equal((await req('POST','/__jalees/message',input,cookie,'https://foreign.invalid')).statusCode,403)
  assert.equal(calls,0)
  const answer=await req('POST','/__jalees/message',input,cookie)
  assert.equal(answer.statusCode,200,answer.body)
  assert.equal(answer.json().kind,'explanation')
  assert.equal(calls,2)
  assert.deepEqual((await req('POST','/__jalees/message',input,cookie)).json(),answer.json())
  assert.equal(calls,2)
  const url='/__jalees/majlis'
  const g=(await req('GET',url,undefined,cookie)).json()
  assert.equal(g.fixtureMode,true)
  assert.deepEqual(g.liveBudget,{remaining:8,stopped:false})
  const open=await req('POST',url+'/start',{epoch:g.epoch,mentor:'al-jahiz',level:'foundation'},cookie)
  assert.equal(open.statusCode,200,open.body)
  let state=open.json()
  const send=async(action,text='',evidence='')=>{
    const res=await req('POST',url+'/turn',{epoch:g.epoch,session:state.session,revision:state.revision,id:'step-'+state.revision,action,text,evidence},cookie)
    assert.equal(res.statusCode,200,res.body);state=res.json()
  }
  await send('ready')
  for(let i=0;i<5;i++){const e=syntheticGuidedExample(state.mentor,state.stage);assert.ok(e);await send('respond',e.text,e.evidence)}
  assert.equal(state.stage,'reflection')
  assert.equal(calls,10)
  assert.deepEqual(runtime.status(),{remaining:0,stopped:true})
  const example=syntheticGuidedExample(state.mentor,state.stage)
  const exhausted=await req('POST',url+'/turn',{epoch:g.epoch,session:state.session,revision:state.revision,id:'exhausted',action:'respond',...example},cookie)
  assert.equal(exhausted.statusCode,429)
  assert.equal(calls,10)
  const after=(await req('GET',url,undefined,cookie)).json()
  assert.deepEqual(after.current,state)
  assert.equal((await req('GET','/__jalees/progress',undefined,cookie)).statusCode,404)
  assert.equal((await req('POST','/__jalees/logout',{},cookie,'https://foreign.invalid')).statusCode,403)
  assert.equal((await req('POST','/__jalees/logout',{})).statusCode,403)
  const closed=await req('POST','/__jalees/logout',{},cookie)
  assert.equal(closed.statusCode,200)
  assert.deepEqual(closed.json(),{closed:true})
  assert.match(closed.headers['set-cookie'],/Max-Age=0/)
  assert.equal((await req('GET','/__jalees/status',undefined,cookie)).statusCode,403)
  assert.equal((await req('GET',entry)).statusCode,403)
  assert.equal(calls,10)
})
