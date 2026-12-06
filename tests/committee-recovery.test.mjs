import test from 'node:test'
import assert from 'node:assert/strict'
import { readCommitteeConfig } from '../server/ai/hosted-live.ts'
import { openRouterProvider } from '../server/ai/http.ts'
import { createOpenEducationHandler } from '../server/ai/open-education.ts'
import { session } from '../server/ai/pipeline.ts'
const origin='https://jalees-shiraa-2026-staging.onrender.com'
const env={JALEES_COMMITTEE_DEMO:'true',JALEES_DEPLOYMENT_MODE:'staging',AI_PROVIDER:'mock',AI_LIVE:'false',AI_ADULT_SYNTHETIC_TEST:'true',JALEES_HOSTED_LIVE_PREVIEW:'false',RENDER:'true',RENDER_SERVICE_ID:'srv-dca4ublg1s2s73aivjk0',RENDER_EXTERNAL_URL:origin,JALEES_STAGING_ORIGIN:origin,NEXT_PUBLIC_JALEES_STAGING_ORIGIN:origin,PORT:'10000',JALEES_STAGING_ACCESS_SECRET:'a'.repeat(64)}
test('explicit committee mode isolates network configuration from saved provider and storage secrets',()=>{
  const config=readCommitteeConfig({...env,GROQ_API_KEY:'unused',JALEES_CHECKPOINT_DB_URL:'unused'})
  assert.deepEqual(Object.keys(config).sort(),['accessDigest','origin','port'])
  assert.equal(config.origin,origin)
  for(const patch of [{AI_LIVE:'true'},{AI_PROVIDER:'groq'},{JALEES_COMMITTEE_DEMO:''},{JALEES_HOSTED_LIVE_PREVIEW:'true'},{RENDER_SERVICE_ID:'other'},{JALEES_STAGING_ORIGIN:'https://other.onrender.com'},{CI:'true'}])assert.throws(()=>readCommitteeConfig({...env,...patch}))
})
test('greetings and thanks bypass live provider and preserve session revision',async()=>{
  const handle=createOpenEducationHandler(async()=>assert.fail('No inference for greetings'))
  const state=session('owner','pilot',0,{mode:'general',domain:'literature',mentor:''})
  for(const [revision,text] of ['مرحبا','شكرا'].entries()){
    const reply=await handle({principal:'owner',state,request:{id:'g-'+revision,revision,text,op:'message'},signal:new AbortController().signal})
    assert.equal(reply.kind,'social');assert.equal(reply.revision,revision+1)
  }
})
test('OpenRouter candidate sends only named free model and privacy/price constraints; rejects nonzero or missing reported cost',async t=>{
  const model='example/model:free',key='sk-or-v1-'+'x'.repeat(64)
  let charge=0,calls=0
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    calls++
    assert.equal(url,'https://openrouter.ai/api/v1/chat/completions')
    assert.equal(init.redirect,'error')
    const body=JSON.parse(init.body)
    assert.equal(body.model,model)
    assert.deepEqual(body.provider,{only:['example'],allow_fallbacks:false,require_parameters:true,data_collection:'deny',zdr:true,max_price:{prompt:0,completion:0,request:0}})
    return Response.json({model,choices:[{finish_reason:'stop',message:{content:'{}'}}],usage:{cost:charge,prompt_tokens:10,completion_tokens:1}})
  })
  assert.throws(()=>openRouterProvider({model:'example/paid',apiKey:key,providers:['example']}))
  assert.throws(()=>openRouterProvider({model,apiKey:key,providers:[]}))
  const provider=openRouterProvider({model,apiKey:key,providers:['example']})
  const messages=[{role:'system',content:'Synthetic example'},{role:'user',content:'JSON'}],signal=new AbortController().signal
  assert.deepEqual(await provider(messages,128,signal),{content:'{}',usage:{prompt_tokens:10,completion_tokens:1}})
  charge=1;await assert.rejects(provider(messages,128,signal))
  charge=undefined;await assert.rejects(provider(messages,128,signal))
  assert.equal(calls,3)
})
