import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp,writeFile,rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { configuredProvider, modelId, mockProvider } from '../server/ai/providers.ts'
import { build } from '../server/ai/retrieval.ts'
import { fileURLToPath } from 'node:url'
import { compile } from '../server/ai/compile.ts'
import { fromEnvironment } from '../server/ai/app.ts'
import { session,createPipeline } from '../server/ai/pipeline.ts'
import { fixtureIndex,message } from './ai-support.mjs'
import { smoke } from '../scripts/smoke-qwen.mjs'

const env={AI_PROVIDER:'groq',AI_LIVE:'true',AI_INTERNAL_TEST:'true',AI_ADULT_SYNTHETIC_TEST:'true',
  GROQ_API_KEY:'fixture-secret',GROQ_MODEL:'qwen/qwen3.8-27b'}
const msgs=[{role:'user',content:'fixture-private-message'}]
const signal=new AbortController().signal
const response=(content,finish='stop')=>Response.json({choices:[{finish_reason:finish,message:{content}}],
  usage:{prompt_tokens:30,completion_tokens:123,total_tokens:153}})

test('Qwen configuration, temperature, model and completion bounds',async t=>{
  assert.equal(modelId,env.GROQ_MODEL)
  for(const config of [{AI_ADULT_SYNTHETIC_TEST:'false'},{GROQ_MODEL:'llama-3.1-8b-instant'},
    ...['',' ','-1','2.01','Infinity','NaN','0x1'].map(v=>({GROQ_TEMPERATURE:v}))])
    assert.throws(()=>configuredProvider({...env,...config}))
  let body
  t.mock.method(globalThis,'fetch',async(_,init)=>{body=JSON.parse(init.body);return response('{}')})
  for(const temperature of [0,0.2,2]){
    const provider=configuredProvider({...env,GROQ_TEMPERATURE:String(temperature)})
    await provider(msgs,128,signal)
    assert.deepEqual(body,{model:modelId,messages:msgs,max_completion_tokens:128,stream:false,temperature,
      reasoning_effort:'none',reasoning_format:'hidden',response_format:{type:'json_object'}})
    for(const cap of [0,513,1.5]) await assert.rejects(provider(msgs,cap,signal),{diagnostic:'invalid_provider_request'})
  }
})
test('upstream failures expose only bounded diagnostic categories',async t=>{
  const provider=configuredProvider(env)
  let current
  t.mock.method(globalThis,'fetch',async()=>current())
  const secret='fixture-secret / fixture-private-message'
  const cases=[
    [401,'bad_key','authentication_failure'],[403,'forbidden','authentication_failure'],
    [404,'','model_unavailable'],[400,'model_decommissioned','model_unavailable'],
    [403,'model_permission_blocked_org','model_unavailable'],[400,'bad_parameter','invalid_provider_request'],
    [429,'','provider_rate_limit'],[504,'','timeout'],[400,'json_validate_failed','invalid_generation'],[500,'','provider_failure']]
  for(const [status,code,diagnostic] of cases){
    current=()=>Response.json({error:{code,message:secret,failed_generation:secret}},{status})
    await assert.rejects(provider(msgs,512,signal),err=>{
      assert.equal(err.diagnostic,diagnostic)
      assert.doesNotMatch(String(err)+JSON.stringify(err),/fixture-secret|fixture-private/)
      return true
    })
  }
  current=()=>{throw Error(secret)}
  await assert.rejects(provider(msgs,512,signal),{diagnostic:'network_failure'})
  current=()=>new Response(secret)
  await assert.rejects(provider(msgs,512,signal),{diagnostic:'invalid_generation'})
})
test('synthetic-only corpus is required for a live process',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'qwen-scope-'))
  try {
    const path=join(dir,'index.json')
    await writeFile(path,JSON.stringify(build([{id:'legacy',text:'عبارة اختبار',stage:0,approved:true,lesson:'sample'}])))
    assert.throws(()=>fromEnvironment({...env,AI_INTERNAL_TOKEN:'f'.repeat(32),AI_INDEX:path}),/synthetic knowledge/)
  } finally {await rm(dir,{recursive:true,force:true})}
})
test('environment gateway rejects free text before provider invocation on both routes',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'jalees-fixed-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const path=join(dir,'pilot.json')
  await compile(fileURLToPath(new URL('../knowledge/synthetic/pilot/',import.meta.url)),path)
  const token='fixture'.repeat(5)
  const app=fromEnvironment({...env,AI_INDEX:path,AI_INTERNAL_TOKEN:token},()=>{})
  t.after(()=>app.close())
  const outbound=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected provider call')})
  for(const mode of ['general','majlis']){
    const r=await app.inject({method:'POST',url:'/internal/ai/'+mode,headers:{authorization:'Bearer '+token},
      payload:message(0,'هل الفاعل مرفوع؟')})
    assert.equal(r.statusCode,403)
  }
  assert.equal(outbound.mock.callCount(),0)
})
test('Qwen usage, UTF-8 estimate, failed turns and quota at the pipeline boundary',async t=>{
  const index=await fixtureIndex()
  const events=[]
  let truncated=true
  let estimated
  const fetchDouble=t.mock.method(globalThis,'fetch',async(_,init)=>{
    const {messages}=JSON.parse(init.body)
    estimated=64+messages.reduce((s,m)=>s+Buffer.byteLength(m.content),0)
    const draft=await mockProvider(messages)
    return response(draft.content,truncated?'length':'stop')
  })
  const state=session('tester','sample',0,{mode:'general',domain:'literature',mentor:''})
  const options={provider:configuredProvider(env),index,policy:()=>({allow:true}),metrics:m=>events.push(m)}
  const handle=createPipeline({...options,perMinute:2})
  const args={state,principal:'tester',request:message()}
  await assert.rejects(handle(args),{status:502})
  assert.equal(state.revision,0)
  assert.equal(events[0].failedGenerationTurns,1)
  assert.equal(events[0].billedOutput,123)
  truncated=false
  await handle(args)
  assert.equal(events[1].inputTokenEstimate,estimated)
  assert.equal(events[1].billedInput,30)
  assert.equal(events[1].calls,1)
  assert.equal(events[1].failedGenerationTurns,0)
  await assert.rejects(handle({...args,request:message(1)}),{status:429})
  for(const budget of [{inputTokens:64,inputBudget:16384},{inputTokens:4096,inputBudget:48}])
    await assert.rejects(createPipeline({...options,...budget})({...args,request:message(1)}),{status:413})
  assert.equal(fetchDouble.mock.callCount(),2)
})
test('Qwen cancellation and deadline abort fetch and release the session without committing',async t=>{
  const index=await fixtureIndex()
  let entered
  let observed
  t.mock.method(globalThis,'fetch',async(_,init)=>{
    observed=init.signal
    entered()
    return new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(Error('private detail')),{once:true}))
  })
  for(const diagnostic of ['cancelled','timeout']){
    const ready=new Promise(resolve=>{entered=resolve})
    const state=session('tester','sample',0,{mode:'general',domain:'literature',mentor:''})
    const control=new AbortController()
    const handle=createPipeline({index,provider:configuredProvider(env),policy:()=>({allow:true}),timeout:diagnostic==='timeout'?60:1000})
    const keepAlive=setTimeout(()=>{},2000)
    try{
      const turn=handle({state,principal:'tester',request:message(),signal:control.signal})
      await ready
      if(diagnostic==='cancelled') control.abort()
      await assert.rejects(turn,{status:408,diagnostic})
      assert.equal(observed.aborted,true)
      assert.equal(state.revision,0)
      assert.equal(state.busy,false)
    }finally{clearTimeout(keepAlive)}
  }
})
test('smoke traverses loopback and accepts only an application-validated explanation',async t=>{
  const localFetch=globalThis.fetch
  let invalid=false
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    if(new URL(url).hostname==='127.0.0.1') return localFetch(url,init)
    assert.equal(url,'https://api.groq.com/openai/v1/chat/completions')
    const {messages}=JSON.parse(init.body)
    return response(invalid?'{}':(await mockProvider(messages)).content)
  })
  const ok=await smoke(env)
  assert.equal(ok.validated,true)
  assert.equal(ok.metrics[0].completionsReturned,1)
  assert.equal(ok.metrics[0].reportedOutput,123)
  assert.equal(ok.metrics[0].failedGenerationRate,0)
  invalid=true
  const failed=await smoke(env)
  assert.equal(failed.validated,false)
  assert.equal(failed.status,502)
  assert.equal(failed.metrics[0].failedGenerationRate,1)
  assert.doesNotMatch(JSON.stringify([ok,failed]),/fixture-secret|النهر|Bearer/)
})
