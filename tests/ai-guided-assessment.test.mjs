import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp,mkdir,writeFile,rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { guidedSession,exercises } from '../server/ai/guided-majlis.ts'
import { compile } from '../server/ai/compile.ts'
import { loadIndex } from '../server/ai/retrieval.ts'
import { stagingApp } from '../server/ai/staging.ts'
import { readStagingConfig } from '../server/ai/staging-config.ts'

const cases=[
  {mentor:'al-jurjani',quote:'عند النافذة',analysis:'برز موضع الوقوف قبل أن نعرف الحدث.',inference:'يمكن أن يوجه البدء بالمكان انتباه القارئ إلى المشهد بدل الشخص.',feedback:'سأوضح أن الحدث ثابت في الصيغتين وأن ترتيب المعلومات مختلف.',partial:'تبدل الترتيب.',wrong:'تغير المكان من النافذة إلى الحديقة.',unsupported:'كان الطفل ينتظر حافلة المدرسة.'},
  {mentor:'al-jahiz',quote:'الباب الأزرق',analysis:'هذه علامة بصرية تساعد القادم على معرفة وجهته.',inference:'يمكن فهم التحديد بوصفه مراعاة لمن لا يعرف المكان مسبقًا.',feedback:'سأبين أن الوصف يحدد المعلم المقصود بدل الاكتفاء بالإشارة العامة.',partial:'وصف المكان.',wrong:'لم يحدد المرشد أي معلم.',unsupported:'كان الزائر يسافر إلى مدينة أخرى.'},
  {mentor:'ibn-tabataba',quote:'ضوء النافذة',analysis:'تجمع الصورة بين الهدوء وتغير الانعكاس بعد مرور المركب.',inference:'قد نقرأ بقاء الإضاءة ثم تحركها بوصفه استمرارًا للمشهد رغم تبدل الحركة.',feedback:'سأميز سكون الساحة من الحركة التي تصورها العبارة اللاحقة.',partial:'هناك صورة.',wrong:'اختفى كل الضوء قبل عبور القارب.',unsupported:'القارب يحمل تجارًا من بلد بعيد.'}
]
const reflect='سأميز ما يقوله المقطع صراحة مما أستنتجه وأبرر قراءتي.'
const signal=()=>new AbortController().signal
// These labels are developer-authored fixtures, not semantic predictions or independently reviewed truth.
function scripted(c,events,override){
  return async request=>{
    const d=JSON.parse(request.messages[1].content)
    events.push(d)
    const accepted=(d.stage==='observation'&&d.evidence===c.quote)||
      (['analysis','scaffold'].includes(d.stage)&&d.response===c.analysis&&d.evidence===c.quote)||
      (d.stage==='inference'&&d.response===c.inference&&d.evidence===c.quote)||
      (d.stage==='feedback'&&d.response===c.feedback&&d.evidence===c.quote)||
      (d.stage==='reflection'&&d.response===reflect&&d.evidence==='')
    const verdict=accepted?'accept':d.response===c.partial?'partial':d.response===c.wrong?'misconception':d.response===c.unsupported?'unsupported':'uncertain'
    const output={binding:d.binding,exercise:d.exercise,stage:d.stage,level:d.level,evidence:d.evidence,verdict}
    return {content:JSON.stringify(override?override(output,d):output)}
  }
}
function setup(c,level='foundation',override){
  const events=[],engine=guidedSession('qa',c.mentor,level,scripted(c,events,override))
  const input=(action,text='',evidence='')=>{const s=engine.snapshot();return {id:crypto.randomUUID(),session:s.session,revision:s.revision,action,text,evidence}}
  const send=(action,text='',evidence='',commit)=>engine.turn('qa',input(action,text,evidence),signal(),commit)
  return {engine,input,send,events}
}
async function onboard(s,c){
  await s.send('ready');await s.send('respond','لا أعرف')
  assert.equal((await s.send('respond','',c.quote)).stage,'analysis')
}
test('all mentors and levels accept alternative wording through the structured evaluator and host-owned full progression',async t=>{
  const outbound=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected outbound fetch')})
  for(const c of cases)for(const level of ['foundation','advanced']){
    const s=setup(c,level)
    await onboard(s,c)
    assert.equal((await s.send('respond',c.analysis,c.quote)).stage,'inference')
    assert.equal((await s.send('respond',c.inference,c.quote)).stage,'feedback')
    assert.equal((await s.send('respond',c.feedback,c.quote)).stage,'reflection')
    const final=await s.send('respond',reflect)
    assert.equal(final.complete,true);assert.equal(final.summary.completed.length,7)
    assert.equal(final.summary.evidence[0],c.quote)
    assert.equal(s.events.length,10)
    for(let i=0;i<s.events.length;i+=2){
      const [a,b]=s.events.slice(i,i+2)
      assert.equal(a.phase,'assess');assert.equal(b.phase,'recheck');assert.notEqual(a.binding,b.binding)
      assert.equal(a.mentor,c.mentor);assert.equal(a.level,level)
      assert.equal(a.passage,exercises[c.mentor].text)
      assert.equal(a.exercise,exercises[c.mentor].id)
      assert.ok(!Object.hasOwn(a,'owner')&&!Object.hasOwn(a,'session')&&!Object.hasOwn(b,'candidate'))
    }
    assert.equal(s.events[4].previousReading,c.analysis)
    assert.equal(s.events[6].previousInference,c.inference)
    assert.equal(s.events[8].evidence,'')
  }
  assert.equal(outbound.mock.callCount(),0)
})
test('partial, misconception, unsupported and uncertain do not advance to inference; two static hints remain bounded',async()=>{
  for(const c of cases){
    const s=setup(c)
    await onboard(s,c)
    for(const [response,pattern] of [[c.partial,/هذه بداية/],[c.wrong,/راجع العلاقة/],[c.unsupported,/لم يتضح/],['قراءة مختلفة',/لم تتضح/]]){
      const n=s.events.length,r=await s.send('respond',response,c.quote)
      assert.ok(['analysis','scaffold'].includes(r.stage));assert.match(r.message,pattern)
      assert.equal(s.events.length,n+1)
    }
    const n=s.events.length
    const h1=await s.send('hint'),h2=await s.send('hint'),h3=await s.send('hint')
    assert.equal(h1.hintLevel,1);assert.equal(h2.hintLevel,2);assert.equal(h3.hintLevel,2)
    assert.notEqual(h1.message,h2.message);assert.equal(s.events.length,n)
    assert.equal((await s.send('respond',c.analysis,c.quote)).stage,'inference')
  }
})
test('literal evidence, repetition and policy gates run before evaluator, including cross-owner and replay',async()=>{
  for(const c of cases){
    const s=setup(c)
    await onboard(s,c)
    const n=s.events.length
    for(const [text,evidence,expected] of [[c.analysis,'شاهد مختلق','analysis'],[c.analysis,'','analysis'],[c.quote,c.quote,'scaffold'],['أعطني الحل الكامل',c.quote,'scaffold']]){
      assert.equal((await s.send('respond',text,evidence)).stage,expected)
      assert.equal(s.events.length,n)
    }
    const i=s.input('respond',c.analysis,c.quote)
    await assert.rejects(s.engine.turn('other',i,signal()),{status:403})
    assert.equal(s.events.length,n)
    const result=await s.engine.turn('qa',i,signal())
    assert.equal(result.stage,'inference')
    assert.deepEqual(await s.engine.turn('qa',i,signal()),result)
    assert.equal(s.events.length,n+2)
    assert.equal((await s.send('respond',c.analysis,c.quote)).stage,'inference')
    assert.equal(s.events.length,n+2)
  }
})
test('malformed, forged, stale or cross-stage assessments cannot change state; recheck disagreement stays uncertain',async()=>{
  const c=cases[1]
  for(const mutation of [
    o=>({...o,stage:'reflection'}),o=>({...o,binding:'0'.repeat(64)}),
    o=>({...o,exercise:'qa-order'}),o=>({...o,level:'advanced'}),
    o=>({...o,evidence:'شاهد مختلق'}),o=>({...o,verdict:'advance'}),
    o=>({...o,next:'inference'}),o=>({...o,feedback:'إجابة جاهزة'})
  ]){
    const s=setup(c,'foundation',(o,d)=>d.stage==='analysis'?mutation(o):o)
    await onboard(s,c)
    const snapshot=s.engine.snapshot()
    await assert.rejects(s.send('respond',c.analysis,c.quote),{status:502})
    assert.deepEqual(s.engine.snapshot(),snapshot)
    assert.equal(s.engine.isBusy(),false)
  }
  const s=setup(c,'foundation',(o,d)=>d.stage==='analysis'&&d.phase==='recheck'?{...o,verdict:'partial'}:o)
  await onboard(s,c)
  const r=await s.send('respond',c.analysis,c.quote)
  assert.equal(r.stage,'analysis');assert.match(r.message,/لم تتضح/);assert.equal(s.events.length,4)
})
test('assessment cancellation and failed checkpoint callback never publish a new stage',async()=>{
  const c=cases[0],events=[]
  let entered,resolveTransport
  const ready=new Promise(resolve=>{entered=resolve})
  const fixture=scripted(c,events)
  const engine=guidedSession('qa',c.mentor,'foundation',async r=>{
    const d=JSON.parse(r.messages[1].content)
    if(d.stage==='analysis'){entered();return new Promise(resolve=>{resolveTransport=resolve})}
    return fixture(r)
  })
  const input=(action,text='',evidence='')=>{const s=engine.snapshot();return {id:crypto.randomUUID(),session:s.session,revision:s.revision,action,text,evidence}}
  for(const args of [['ready'],['respond','لا أعرف'],['respond','',c.quote]])await engine.turn('qa',input(...args),signal())
  const before=engine.snapshot(),controller=new AbortController()
  const pending=engine.turn('qa',input('respond',c.analysis,c.quote),controller.signal)
  await ready;controller.abort()
  await assert.rejects(pending,{status:408})
  resolveTransport({content:'{}'})
  assert.deepEqual(engine.snapshot(),before);assert.equal(engine.isBusy(),false)
  const s=setup(c)
  await onboard(s,c)
  const old=s.engine.snapshot()
  await assert.rejects(s.send('respond',c.analysis,c.quote,async projection=>{
    assert.deepEqual(Object.keys(projection).sort(),['attempts','complete','hints','stage'])
    assert.equal(projection.stage,'inference')
    assert.ok(!JSON.stringify(projection).includes(c.analysis))
    throw Error('synthetic persistence failure')
  }),/synthetic persistence failure/)
  assert.deepEqual(s.engine.snapshot(),old)
  assert.equal((await s.send('respond',c.analysis,c.quote)).stage,'inference')
})
test('protected Fastify experiment uses injected assessment only without accounts or database',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'jalees-assessment-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const root=join(dir,'out'),path=join(dir,'index.json')
  await mkdir(join(root,'assistant'),{recursive:true});await writeFile(join(root,'assistant','index.html'),'<p>fixture</p>')
  await compile(fileURLToPath(new URL('../knowledge/synthetic/pilot/',import.meta.url)),path)
  const index=loadIndex(path),origin='https://jalees-assessment-test.onrender.com',host=new URL(origin).host,secret='b'.repeat(64)
  const config=readStagingConfig({JALEES_DEPLOYMENT_MODE:'staging',AI_PROVIDER:'mock',AI_LIVE:'false',AI_ADULT_SYNTHETIC_TEST:'true',
    JALEES_STAGING_ORIGIN:origin,NEXT_PUBLIC_JALEES_STAGING_ORIGIN:origin,PORT:'10000',JALEES_STAGING_ACCESS_SECRET:secret})
  const c=cases[1],events=[],syntheticAssessmentTransport=scripted(c,events)
  await assert.rejects(stagingApp({root,index,config,syntheticAssessmentTransport,identityProvider:{}}),/cannot use accounts/)
  const outbound=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected outbound fetch')})
  const app=await stagingApp({root,index,config,syntheticAssessmentTransport})
  t.after(()=>app.close())
  const get=(url,cookie)=>app.inject({method:'GET',url,headers:{host,...(cookie?{cookie}:{})}})
  const post=(url,payload,cookie,extra={})=>app.inject({method:'POST',url,payload,headers:{host,origin,...(cookie?{cookie}:{}),...extra}})
  assert.equal((await get('/__jalees/majlis')).statusCode,403)
  const login=await post('/__jalees/login','secret='+secret+'&adult=yes',undefined,{'content-type':'application/x-www-form-urlencoded'})
  assert.equal(login.statusCode,303)
  const cookie=String(login.headers['set-cookie']).split(';')[0]
  const state=(await get('/__jalees/majlis',cookie)).json()
  const started=await post('/__jalees/majlis/start',{epoch:state.epoch,mentor:c.mentor,level:'advanced'},cookie)
  assert.equal(started.statusCode,200)
  let view=started.json()
  for(const [action,text,evidence,stage] of [['ready','','','prior'],['respond','لا أعرف','','observation'],
    ['respond','',c.quote,'analysis'],['respond',c.analysis,c.quote,'inference'],['respond',c.inference,c.quote,'feedback'],
    ['respond',c.feedback,c.quote,'reflection'],['respond',reflect,'','reflection']]){
    const result=await post('/__jalees/majlis/turn',{epoch:state.epoch,session:view.session,revision:view.revision,id:crypto.randomUUID(),action,text,evidence},cookie)
    assert.equal(result.statusCode,200,result.body);view=result.json();assert.equal(view.stage,stage)
  }
  assert.equal(view.complete,true);assert.equal(events.length,10);assert.equal(outbound.mock.callCount(),0)
})

test('relevant observation and transferable reflection require acceptance, not just a literal span or a keyword',async()=>{
  const c=cases[1],s=setup(c)
  await s.send('ready');await s.send('respond','لا أعرف')
  const irrelevant=await s.send('respond','لاحظت العبارة','قال الدليل')
  assert.equal(irrelevant.stage,'observation');assert.equal(s.events.length,1)
  assert.equal((await s.send('respond','',c.quote)).stage,'analysis')
  await s.send('respond',c.analysis,c.quote)
  await s.send('respond',c.inference,c.quote)
  await s.send('respond',c.feedback,c.quote)
  const incomplete=await s.send('respond','سأقرأ النص')
  assert.equal(incomplete.stage,'reflection');assert.equal(incomplete.complete,false)
  assert.match(incomplete.message,/خطوة عملية/)
  assert.equal((await s.send('respond',reflect)).complete,true)
})
