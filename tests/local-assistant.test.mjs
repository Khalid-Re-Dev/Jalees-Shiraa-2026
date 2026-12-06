import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp,mkdir,writeFile,rm,readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile } from '../server/ai/compile.ts'
import { loadIndex } from '../server/ai/retrieval.ts'
import { localAssistantApp,launchLocalAssistant } from '../server/ai/local-assistant.ts'
import { mockProvider } from '../server/ai/providers.ts'
import { syntheticGuidedExample } from '../src/lib/jalees/synthetic-demo.ts'
import { decodeLocalReply,decodeSession,localPrompts,localOrigin } from '../src/lib/jalees/local-assistant.ts'

const host=new URL(localOrigin).host
async function setup(t,provider=mockProvider,mode='mock',dynamicMock=false,metrics,deliveryPreview=false){
  const dir=await mkdtemp(join(tmpdir(),'jalees-local-test-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const path=join(dir,'index.json'),root=join(dir,'out')
  await compile(fileURLToPath(new URL('../knowledge/synthetic/pilot/',import.meta.url)),path)
  await mkdir(join(root,'assistant'),{recursive:true})
  await writeFile(join(root,'assistant','index.html'),'<html>assistant</html>')
  await writeFile(join(dir,'private.txt'),'not public')
  const {app,launchUrl}=await localAssistantApp({root,index:loadIndex(path),provider,mode,dynamicMock,metrics,deliveryPreview})
  t.after(()=>app.close())
  const entry=new URL(launchUrl).pathname
  const request=(method,url,body,headers={})=>app.inject({method,url,headers:{host,...headers},...(body?{payload:body}:{})})
  async function claim(){
    const r=await request('GET',entry)
    assert.equal(r.statusCode,303)
    assert.equal(r.headers.location,'/assistant/?local=1')
    assert.match(r.headers['set-cookie'],/HttpOnly; SameSite=Strict/)
    return r.headers['set-cookie'].split(';')[0]
  }
  return {request,claim,entry}
}
test('local assistant rejects unauthenticated, foreign-origin and non-loopback host requests; one-time launch',async t=>{
  const {request,claim,entry}=await setup(t)
  assert.equal((await request('GET','/__jalees/status')).statusCode,403)
  assert.equal((await request('GET',entry,undefined,{host:'example.com'})).statusCode,403)
  const cookie=await claim()
  assert.equal((await request('GET',entry)).statusCode,403)
  const status=await request('GET','/__jalees/status',undefined,{cookie})
  assert.equal(status.statusCode,200)
  const session=decodeSession(status.json())
  const body={epoch:session.epoch,id:'first',revision:0,text:localPrompts[0]}
  assert.equal((await request('POST','/__jalees/message',body,{cookie})).statusCode,403)
  assert.equal((await request('POST','/__jalees/message',body,{cookie,origin:'https://example.com'})).statusCode,403)
  assert.equal((await request('POST','/__jalees/message',body,{origin:localOrigin})).statusCode,403)
  assert.equal((await request('GET','/assistant/')).statusCode,200)
  assert.equal((await request('GET','/../private.txt')).statusCode,404)
  assert.equal((await request('GET','/__jalees/unknown')).statusCode,404)
})
test('local assistant uses approved synthetic prompts, preserves replay and resets epoch without accepting stale requests',async t=>{
  let calls=0
  const {request,claim}=await setup(t,async(...args)=>{calls++;return mockProvider(...args)})
  const cookie=await claim(),headers={cookie,origin:localOrigin}
  const initial=decodeSession((await request('GET','/__jalees/status',undefined,{cookie})).json())
  const send=(body)=>request('POST','/__jalees/message',body,headers)
  const body={epoch:initial.epoch,id:'first',revision:0,text:localPrompts[0]}
  assert.equal((await send({...body,text:'unapproved personal text'})).statusCode,403)
  assert.equal(calls,0)
  const first=await send(body)
  assert.equal(first.statusCode,200)
  assert.equal(decodeLocalReply(first.json(),0).kind,'explanation')
  const spent=calls
  assert.ok(spent>0)
  assert.deepEqual((await send(body)).json(),first.json())
  assert.equal(calls,spent)
  assert.equal((await send({...body,id:'different'})).statusCode,409)
  const reset=await request('POST','/__jalees/reset',{epoch:initial.epoch},headers)
  assert.equal(reset.statusCode,200)
  const next=decodeSession(reset.json())
  assert.notEqual(next.epoch,initial.epoch)
  assert.equal(next.revision,0)
  assert.equal((await send(body)).statusCode,409)
  assert.equal((await send({...body,epoch:next.epoch})).statusCode,200)
})
test('local browser reply decoder rejects invalid revisions, evidence and response kinds; prompts match the fixed manifest',async()=>{
  const manifest=JSON.parse(await readFile(new URL('../knowledge/evaluation/pilot-routing.json',import.meta.url),'utf8'))
  assert.deepEqual([...localPrompts],manifest.cases.map(c=>c.prompt))
  const body={kind:'explanation',text:'شرح',source:'river',quote:'شاهد',stage:0,revision:1}
  assert.equal(decodeLocalReply(body,0).source.id,'river')
  for(const change of [{revision:2},{kind:'question'},{source:undefined},{quote:''},{stage:1}]){
    assert.throws(()=>decodeLocalReply({...body,...change},0))
  }
  assert.equal(decodeLocalReply({kind:'insufficient_knowledge',text:'لا يوجد شاهد',stage:0,revision:1},0).kind,'insufficient_knowledge')
  assert.throws(()=>decodeSession({epoch:'wrong',mode:'groq',revision:0}))
})
test('local assistant startup is fail-closed outside explicit adult internal synthetic testing',async()=>{
  await assert.rejects(launchLocalAssistant({}),/disabled/)
  await assert.rejects(launchLocalAssistant({AI_LOCAL_ASSISTANT:'true',AI_INTERNAL_TEST:'true',AI_ADULT_SYNTHETIC_TEST:'true',CI:'true'}),/disabled/)
  await assert.rejects(launchLocalAssistant({AI_LOCAL_ASSISTANT:'true',AI_INTERNAL_TEST:'true',AI_ADULT_SYNTHETIC_TEST:'true',NODE_ENV:'production'}),/disabled/)
})

test('dynamic mock routes new questions and followups, switches domains and clears stale evidence',async t=>{
  const events=[]
  const {request,claim}=await setup(t,mockProvider,'mock',true,event=>events.push(event))
  const headers={cookie:await claim(),origin:localOrigin}
  const {epoch,mode}=decodeSession((await request('GET','/__jalees/status',undefined,headers)).json())
  assert.equal(mode,'dynamic-mock')
  let revision=0
  async function turn(text,kind){
    const body={epoch,id:'turn-'+revision,revision,text}
    const response=await request('POST','/__jalees/message',body,headers)
    assert.equal(response.statusCode,200,text)
    const reply=decodeLocalReply(response.json(),revision++)
    assert.equal(reply.kind,kind,text)
    if(kind!=='explanation')assert.equal(events.at(-1).calls,0)
    return reply.source?.id
  }
  const grammar=await turn('هل الفاعل مرفوع؟','explanation')
  assert.equal(await turn('وضح أكثر','explanation'),grammar)
  const poetry=await turn('كيف أعرف القافية؟','explanation')
  assert.notEqual(poetry,grammar)
  await turn('فاعل تشبيه','clarification')
  await turn('وضح أكثر','insufficient_knowledge')
  await turn('مجرة زحل','insufficient_knowledge')
})
test('live transport rejects arbitrary text before generation and dynamic mode rejects injected providers',async t=>{
  let calls=0
  const fake=async()=>{calls++;throw Error('unexpected provider call')}
  const {request,claim}=await setup(t,fake,'groq')
  const headers={cookie:await claim(),origin:localOrigin}
  const {epoch}=decodeSession((await request('GET','/__jalees/status',undefined,headers)).json())
  const response=await request('POST','/__jalees/message',{epoch,revision:0,id:'live',text:'هل الفاعل مرفوع؟'},headers)
  assert.equal(response.statusCode,403)
  assert.equal(calls,0)
  await assert.rejects(setup(t,fake,'mock',true),/built-in mock/)
  await assert.rejects(setup(t,mockProvider,'groq',true),/built-in mock/)
})

test('guided mock routes enforce ownership, host-selected state and stale reset boundaries',async t=>{
  const {request,claim}=await setup(t,mockProvider,'mock',true)
  const url='/__jalees/majlis',headers={origin:localOrigin,cookie:await claim()}
  assert.equal((await request('GET',url)).statusCode,403)
  const {epoch}= (await request('GET',url,undefined,headers)).json()
  const start={epoch,mentor:'al-jahiz'}
  for(const extra of [{exercise:'qa-image'},{stage:'reflection'},{lesson:'imagery'},{mentor:'unknown'},{level:'expert'},{objective:'override'}])
    assert.equal((await request('POST',url+'/start',{...start,...extra},headers)).statusCode,400)
  const session=(await request('POST',url+'/start',start,headers)).json()
  assert.equal(session.exercise,'qa-audience')
  const reset={epoch,session:session.session,revision:0}
  assert.equal((await request('POST',url+'/reset',{...reset,revision:1},headers)).statusCode,409)
  assert.equal((await request('POST',url+'/reset',reset,headers)).statusCode,200)
  assert.equal((await request('POST',url+'/turn',{...reset,id:'stale',text:'',evidence:'',action:'ready'},headers)).statusCode,409)
  assert.equal((await request('POST',url+'/start',start,headers)).statusCode,409)
  const next=(await request('GET',url,undefined,headers)).json()
  assert.equal(next.current,null)
  assert.equal((await request('POST',url+'/start',{...start,epoch:next.epoch},headers)).statusCode,200)
})

test('delivery rehearsal is mock-only, fixed-input, and allows general conversation via the protected local gateway',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{assert.fail('External fetch forbidden')})
  const {request,claim}=await setup(t,mockProvider,'mock',false,undefined,true)
  const headers={cookie:await claim(),origin:localOrigin}
  const status=decodeSession((await request('GET','/__jalees/status',undefined,headers)).json())
  assert.equal(status.mode,'delivery-mock')
  const send=(id,revision,text)=>request('POST','/__jalees/message',{epoch:status.epoch,id,revision,text},headers)
  assert.equal((await send('invalid',0,'unapproved')).statusCode,403)
  const first=await send('first',0,localPrompts[0])
  assert.equal(first.statusCode,200,first.body)
  assert.equal(decodeLocalReply(first.json(),0).kind,'explanation')
  assert.deepEqual((await send('first',0,localPrompts[0])).json(),first.json())
  assert.equal((await send('second',1,'وضح أكثر')).statusCode,200)
  await assert.rejects(setup(t,mockProvider,'groq',false,undefined,true),/mock only/)
  await assert.rejects(setup(t,mockProvider,'mock',true,undefined,true),/mock only/)
  await assert.rejects(setup(t,async()=>{throw Error('must not call')},'mock',false,undefined,true),/mock only/)
  const env={AI_LOCAL_ASSISTANT:'true',AI_INTERNAL_TEST:'true',AI_ADULT_SYNTHETIC_TEST:'true',AI_LOCAL_DELIVERY_PREVIEW:'true',AI_PROVIDER:'groq',AI_LIVE:'true'}
  await assert.rejects(launchLocalAssistant(env),/mock-only/)
})
test('delivery rehearsal exposes only scripted foundation examples and completes a guided journey',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{assert.fail('External fetch forbidden')})
  const {request,claim}=await setup(t,mockProvider,'mock',false,undefined,true)
  const headers={cookie:await claim(),origin:localOrigin},url='/__jalees/majlis'
  const initial=(await request('GET',url,undefined,headers)).json()
  assert.equal(initial.fixtureMode,true)
  const start={epoch:initial.epoch,mentor:'al-jahiz',level:'foundation'}
  assert.equal((await request('POST',url+'/start',{...start,level:'advanced'},headers)).statusCode,403)
  const opened=await request('POST',url+'/start',start,headers)
  assert.equal(opened.statusCode,200,opened.body)
  let state=opened.json()
  const turn=async(action,text='',evidence='',id='step-'+state.revision)=>{
    const res=await request('POST',url+'/turn',{epoch:initial.epoch,session:state.session,revision:state.revision,id,action,text,evidence},headers)
    assert.equal(res.statusCode,200,res.body)
    state=res.json()
  }
  await turn('ready')
  assert.equal(state.stage,'prior')
  const wrong=await request('POST',url+'/turn',{epoch:initial.epoch,session:state.session,revision:state.revision,id:'bad',action:'respond',text:'arbitrary response',evidence:''},headers)
  assert.equal(wrong.statusCode,403)
  for(let i=0;i<6;i++){
    const sample=syntheticGuidedExample(state.mentor,state.stage)
    assert.ok(sample,state.stage)
    await turn('respond',sample.text,sample.evidence)
  }
  assert.equal(state.complete,true)
  assert.ok(state.summary)
  assert.equal(syntheticGuidedExample('__proto__','prior'),null)
  assert.equal(syntheticGuidedExample('al-jahiz','constructor'),null)
})

test('product help and unsupported grammar continuation give visible bounded replies without provider calls',async t=>{
  t.mock.method(globalThis,'fetch',async()=>assert.fail('No external network'))
  const events=[]
  const {request,claim}=await setup(t,mockProvider,'mock',true,event=>events.push(event))
  const headers={cookie:await claim(),origin:localOrigin}
  const {epoch}=decodeSession((await request('GET','/__jalees/status',undefined,headers)).json())
  let revision=0
  async function ask(text,kind,expected){
    const response=await request('POST','/__jalees/message',{epoch,revision,id:'help-'+revision,text},headers)
    assert.equal(response.statusCode,200,response.body)
    const reply=decodeLocalReply(response.json(),revision++)
    assert.equal(reply.kind,kind)
    assert.match(reply.text,expected)
    if(kind!=='explanation'){assert.equal(events.at(-1).calls,0);assert.equal(reply.source,undefined)}
  }
  await ask('ما هو هذا؟','social',/منصة تعليمية/)
  await ask('ما هي منصة جليس؟','social',/منصة تعليمية/)
  await ask('ماذا يعني جليس؟ ولما تم اختيار هذا الاسم في المنصة ؟','social',/الجليس هو من تجالسه/)
  await ask('كيف أبدأ مجلسًا؟','social',/اختر جليسك/)
  await ask('أعرب الفاعل','clarification',/حضر الطالب/)
  await ask('أحمد يلعب في الحديقة','insufficient_knowledge',/لا تدعم إعراب جمل جديدة/)
  await ask('ما جذر كلمة مكتوب؟','explanation',/كتب/)
  await ask('أعرب الفاعل','clarification',/حضر الطالب/)
  await ask('حضر الطالب','explanation',/الطالب/)
})
