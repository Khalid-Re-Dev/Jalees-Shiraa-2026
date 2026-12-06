import { syntheticMockGuidedExample } from '../src/lib/jalees/synthetic-demo.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile } from '../server/ai/compile.ts'
import { loadIndex } from '../server/ai/retrieval.ts'
import { stagingApp } from '../server/ai/staging.ts'
import { readStagingConfig } from '../server/ai/staging-config.ts'
import { syntheticConversationProvider } from '../server/ai/conversation.ts'
import { chatProvider, modelId } from '../server/ai/http.ts'

const origin='https://jalees-integration-test.onrender.com'
const secret='a'.repeat(64)
const env={JALEES_DEPLOYMENT_MODE:'staging',AI_PROVIDER:'mock',AI_LIVE:'false',AI_ADULT_SYNTHETIC_TEST:'true',JALEES_STAGING_ORIGIN:origin,NEXT_PUBLIC_JALEES_STAGING_ORIGIN:origin,PORT:'10000',JALEES_STAGING_ACCESS_SECRET:secret}
async function setup(t,transport){
  const root=await mkdtemp(join(tmpdir(),'jalees-integration-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  await mkdir(join(root,'assistant'))
  await writeFile(join(root,'assistant','index.html'),'synthetic fixture')
  const path=join(root,'index.json')
  await compile(fileURLToPath(new URL('../knowledge/synthetic/pilot/',import.meta.url)),path)
  const options={config:readStagingConfig(env),root,index:loadIndex(path),offlineIntegrationProvider:transport}
  const app=await stagingApp(options)
  t.after(()=>app.close())
  const headers={host:new URL(origin).host,origin}
  const request=(method,url,payload,cookie)=>app.inject({method,url,headers:{...headers,...(cookie?{cookie}:{}),...(typeof payload==='string'?{'content-type':'application/x-www-form-urlencoded'}:{})},...(payload!==undefined?{payload}:{})})
  async function login(){
    const res=await request('POST','/__jalees/login','adult=yes&secret='+secret)
    assert.equal(res.statusCode,303)
    return res.headers['set-cookie'].split(';')[0]
  }
  return {app,options,request,login}
}
const usage={prompt_tokens:100,completion_tokens:20}
function scripted(counter){
  return async(messages,maxTokens,signal)=>{
    counter.count++
    const data=JSON.parse(messages[1].content)
    const result=data.binding?{content:JSON.stringify({binding:data.binding,exercise:data.exercise,stage:data.stage,level:data.level,evidence:data.evidence,verdict:data.response.includes('بعيدة')?'misconception':'accept'})}:await syntheticConversationProvider(messages,maxTokens,signal)
    return {...result,usage}
  }
}
const samples={
  'al-jurjani':['عند النافذة','أعرف أن ترتيب الكلمات يؤثر في المعنى','تقديم المكان يلفت الانتباه إلى النافذة','يبدأ المشهد بالمكان قبل ذكر الطفل','سأوضح أن المكان جاء في أول الجملة الثانية','سأقارن ترتيب الكلمات في نص جديد'],
  'al-jahiz':['الباب الأزرق','أعرف أن البيان يساعد المخاطب','اللون يميز الباب المطلوب من الأبواب الأخرى','الوصف يجعل الإرشاد أوضح للزائر','سأوضح كيف يميز اللون الباب عن غيره','سأربط كل وصف بحاجة المخاطب'],
  'ibn-tabataba':['الضوء','أعرف أن الصورة تربط أجزاء النص','تغير الضوء يصور الحركة بعد السكون','انتقال المشهد من السكون إلى الحركة يربط الجزأين','سأوضح أثر عبور القارب في تغير الضوء','سأقارن الصورة في بداية النص ونهايته']
}
async function council(request,cookie,mentor){
  const info=(await request('GET','/__jalees/majlis',undefined,cookie)).json()
  const start=await request('POST','/__jalees/majlis/start',{epoch:info.epoch,mentor,level:'foundation'},cookie)
  assert.equal(start.statusCode,200,start.body)
  let state=start.json()
  const payload=(id,action,text='',evidence='')=>({epoch:info.epoch,session:state.session,revision:state.revision,id,action,text,evidence})
  async function turn(id,action,text='',evidence=''){
    const data=payload(id,action,text,evidence)
    const res=await request('POST','/__jalees/majlis/turn',data,cookie)
    assert.equal(res.statusCode,200,res.body)
    state=res.json()
    return data
  }
  return {turn,payload,state:()=>state}
}
test('protected integration shares one budget, rejects arbitrary input and preserves replay, isolation and logout',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{assert.fail('Network forbidden')})
  const counter={count:0}
  const {request,login,app,options}=await setup(t,scripted(counter))
  await assert.rejects(stagingApp({...options,identityProvider:{}}))
  await assert.rejects(stagingApp({...options,checkpointRepository:{}}))
  await assert.rejects(stagingApp({...options,syntheticAssessmentTransport:async()=>({})}))
  assert.throws(()=>readStagingConfig({...env,AI_PROVIDER:'groq',AI_LIVE:'true'}))
  assert.equal((await request('GET','/__jalees/status')).statusCode,403)
  const a=await login(),b=await login()
  const status=(await request('GET','/__jalees/status',undefined,a)).json()
  assert.equal(status.mode,'staging-mock')
  assert.equal(status.integrationMode,'offline-contract')
  const general={epoch:status.epoch,id:'g1',revision:0,text:'ما معنى النهر في المشهد؟'}
  assert.equal((await app.inject({method:'POST',url:'/__jalees/message',headers:{host:new URL(origin).host,origin:'https://foreign.invalid',cookie:a},payload:general})).statusCode,403)
  assert.equal((await request('POST','/__jalees/message',{...general,text:'arbitrary synthetic negative control'},a)).statusCode,403)
  assert.equal((await request('POST','/__jalees/message',general,b)).statusCode,409)
  assert.equal(counter.count,0)
  const reply=await request('POST','/__jalees/message',general,a)
  assert.equal(reply.statusCode,200,reply.body)
  assert.equal(reply.json().kind,'explanation')
  assert.equal(counter.count,2)
  assert.deepEqual((await request('POST','/__jalees/message',general,a)).json(),reply.json())
  assert.equal(counter.count,2)
  const c=await council(request,a,'al-jahiz')
  const [q,prior,analysis,inference,feedback,reflection]=samples['al-jahiz']
  await c.turn('r','ready')
  await c.turn('p','respond',prior)
  const observation=await c.turn('o','respond',q,q)
  assert.equal(c.state().stage,'analysis')
  assert.equal(counter.count,4)
  assert.equal((await request('POST','/__jalees/majlis/turn',observation,b)).statusCode,409)
  assert.deepEqual((await request('POST','/__jalees/majlis/turn',observation,a)).json(),c.state())
  assert.equal(counter.count,4)
  assert.equal((await request('POST','/__jalees/majlis/turn',c.payload('bad','respond','arbitrary text',q),a)).statusCode,403)
  await c.turn('a','respond',analysis,q)
  await c.turn('i','respond',inference,q)
  await c.turn('f','respond',feedback,q)
  assert.equal(c.state().stage,'reflection')
  assert.equal(counter.count,10)
  const denied=await request('POST','/__jalees/majlis/turn',c.payload('end','respond',reflection),a)
  assert.equal(denied.statusCode,429)
  const current=(await request('GET','/__jalees/majlis',undefined,a)).json().current
  assert.deepEqual(current,c.state())
  assert.equal(counter.count,10)
  assert.equal((await request('POST','/__jalees/logout',undefined,a)).statusCode,303)
  assert.equal((await request('GET','/__jalees/status',undefined,a)).statusCode,403)
  assert.equal((await request('GET','/__jalees/status',undefined,b)).json().revision,0)
})
for(const mentor of Object.keys(samples))test('complete fixed guided journey: '+mentor,async t=>{
  t.mock.method(globalThis,'fetch',async()=>{assert.fail('Network forbidden')})
  const counter={count:0}
  const {request,login}=await setup(t,scripted(counter))
  const cookie=await login(),c=await council(request,cookie,mentor)
  const [q,prior,analysis,inference,feedback,reflection]=samples[mentor]
  await c.turn('r','ready')
  await c.turn('p','respond',prior)
  await c.turn('o','respond',q,q)
  await c.turn('a','respond',analysis,q)
  await c.turn('i','respond',inference,q)
  await c.turn('f','respond',feedback,q)
  await c.turn('e','respond',reflection)
  assert.equal(c.state().complete,true)
  assert.ok(c.state().summary)
  assert.equal(counter.count,10)
})
test('fixed negative assessment holds stage; no silent advancement',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{assert.fail('Network forbidden')})
  const counter={count:0}
  const {request,login}=await setup(t,scripted(counter))
  const cookie=await login(),c=await council(request,cookie,'al-jahiz')
  const [q,prior]=samples['al-jahiz']
  await c.turn('r','ready')
  await c.turn('p','respond',prior)
  await c.turn('o','respond',q,q)
  await c.turn('wrong','respond','اللون يخبرنا أن الساحة بعيدة',q)
  assert.equal(c.state().stage,'analysis')
  assert.equal(counter.count,3)
  assert.equal(c.state().complete,false)
})

test('reset rotates epochs and rejects delayed guided requests without calling the provider',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{assert.fail('Network forbidden')})
  const counter={count:0}
  const {request,login}=await setup(t,scripted(counter))
  const cookie=await login(),c=await council(request,cookie,'al-jurjani')
  const stale=c.payload('delayed','ready')
  const old=(await request('GET','/__jalees/status',undefined,cookie)).json()
  const reset=await request('POST','/__jalees/reset',{epoch:old.epoch},cookie)
  assert.equal(reset.statusCode,200)
  assert.notEqual(reset.json().epoch,old.epoch)
  assert.equal((await request('POST','/__jalees/majlis/turn',stale,cookie)).statusCode,409)
  assert.equal((await request('GET','/__jalees/majlis',undefined,cookie)).json().current,null)
  assert.equal(counter.count,0)
})
test('logout cancels in-flight provider work and late completion cannot be delivered',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{assert.fail('Network forbidden')})
  let enter,release
  const entered=new Promise(resolve=>{enter=resolve})
  const held=new Promise(resolve=>{release=resolve})
  let calls=0
  const {request,login}=await setup(t,async(messages,maxTokens,signal)=>{
    calls++
    enter()
    await held
    return {...await syntheticConversationProvider(messages,maxTokens,new AbortController().signal),usage}
  })
  const cookie=await login()
  const status=(await request('GET','/__jalees/status',undefined,cookie)).json()
  const pending=request('POST','/__jalees/message',{epoch:status.epoch,id:'pending',revision:0,text:'ما معنى النهر في المشهد؟'},cookie)
  try {
    await entered
    assert.equal((await request('POST','/__jalees/logout',undefined,cookie)).statusCode,303)
    const result=await pending
    assert.notEqual(result.statusCode,200)
    assert.equal((await request('GET','/__jalees/status',undefined,cookie)).statusCode,403)
    const next=await login()
    assert.equal((await request('GET','/__jalees/status',undefined,next)).json().revision,0)
    assert.equal(calls,1)
  }finally{release()}
})

test('actual Groq HTTP adapter connects both protected flows through mocked fetch only',async t=>{
  const counter={count:0}
  const provider=scripted(counter)
  const endpoint='https://api.groq.com/openai/v1/chat/completions'
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(url,endpoint)
    assert.equal(init.method,'POST')
    assert.equal(init.redirect,'error')
    assert.equal(init.headers.authorization,'Bearer synthetic-test-only')
    const body=JSON.parse(init.body)
    assert.equal(body.model,modelId)
    assert.equal(body.stream,false)
    assert.deepEqual(body.response_format,{type:'json_object'})
    const result=await provider(body.messages,body.max_completion_tokens,init.signal)
    return Response.json({choices:[{finish_reason:'stop',message:{content:result.content}}],usage:result.usage})
  })
  const {request,login}=await setup(t,chatProvider({endpoint,model:modelId,apiKey:'synthetic-test-only'}))
  const cookie=await login()
  const status=(await request('GET','/__jalees/status',undefined,cookie)).json()
  const reply=await request('POST','/__jalees/message',{epoch:status.epoch,id:'rhetoric',revision:0,text:'ما الفرق بين التشبيه والاستعارة؟'},cookie)
  assert.equal(reply.statusCode,200,reply.body)
  assert.equal(reply.json().kind,'explanation')
  const c=await council(request,cookie,'al-jahiz')
  const [q,prior,analysis]=samples['al-jahiz']
  await c.turn('r','ready')
  await c.turn('p','respond',prior)
  await c.turn('o','respond',q,q)
  await c.turn('a','respond',analysis,q)
  assert.equal(c.state().stage,'inference')
  assert.equal(counter.count,6)
})

test('hosted mock gateway answers platform questions and explicitly rejects unsupported grammar',async t=>{
  t.mock.method(globalThis,'fetch',async()=>assert.fail('No external fetch'))
  const {request,login}=await setup(t)
  const cookie=await login()
  const status=(await request('GET','/__jalees/status',undefined,cookie)).json()
  assert.equal(status.mode,'staging-mock')
  let revision=status.revision
  for(const [text,kind,pattern] of [['ما هو هذا؟','social',/منصة تعليمية/],['ما هي منصة جليس؟','social',/منصة تعليمية/],['ماذا يعني جليس؟ ولما تم اختيار هذا الاسم في المنصة ؟','social',/الجليس هو من تجالسه/],['أعرب الفاعل','clarification',/حضر الطالب/],['أحمد يلعب في الحديقة','insufficient_knowledge',/لا تدعم إعراب جمل جديدة/],['أعرب الفاعل','clarification',/حضر الطالب/],['حضر الطالب','explanation',/الطالب/]]){
    const res=await request('POST','/__jalees/message',{epoch:status.epoch,id:'help-'+revision,revision,text},cookie)
    assert.equal(res.statusCode,200,res.body)
    const reply=res.json();assert.equal(reply.kind,kind,text);assert.match(reply.text,pattern);assert.equal(reply.revision,++revision)
    if(kind!=='explanation')assert.equal(reply.source,undefined)
  }
})

for(const mentor of ['al-jurjani','al-jahiz','ibn-tabataba'])test('hosted mock foundation demonstration reaches summary: '+mentor,async t=>{
  t.mock.method(globalThis,'fetch',async()=>assert.fail('No external fetch'))
  const {request,login}=await setup(t),cookie=await login()
  const url='/__jalees/majlis'
  const info=(await request('GET',url,undefined,cookie)).json()
  const start=await request('POST',url+'/start',{epoch:info.epoch,mentor,level:'foundation'},cookie)
  assert.equal(start.statusCode,200,start.body)
  let state=start.json()
  async function turn(action,text='',evidence=''){
    const res=await request('POST',url+'/turn',{epoch:info.epoch,session:state.session,revision:state.revision,id:'demo-'+state.revision,action,text,evidence},cookie)
    assert.equal(res.statusCode,200,res.body);state=res.json()
  }
  await turn('ready')
  for(const stage of ['prior','observation','analysis','inference','feedback','reflection']){
    assert.equal(state.stage,stage,state.message)
    const example=syntheticMockGuidedExample(mentor,stage)
    assert.ok(example)
    await turn('respond',example.text,example.evidence)
  }
  assert.equal(state.complete,true,state.message)
  assert.ok(state.summary)
})
