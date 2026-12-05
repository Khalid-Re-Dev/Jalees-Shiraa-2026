import test from 'node:test'
import assert from 'node:assert/strict'
import { guidedSession, exercises } from '../server/ai/guided-majlis.ts'

const signal=new AbortController().signal
function setup(mentor='al-jurjani'){
  const engine=guidedSession('qa',mentor)
  const input=(action,text='',evidence='')=>{
    const s=engine.snapshot()
    return {id:crypto.randomUUID(),session:s.session,revision:s.revision,action,text,evidence}
  }
  return {engine,input,send:(action,text,evidence)=>engine.turn('qa',input(action,text,evidence),signal)}
}
test('each host mentor opens its own exercise and reveals the passage only after onboarding',async()=>{
  for(const mentor of Object.keys(exercises)){
    const {engine,send}=setup(mentor)
    assert.equal(engine.snapshot().passage,'')
    assert.equal(engine.snapshot().exercise,exercises[mentor].id)
    assert.match(engine.snapshot().prompt,new RegExp(exercises[mentor].opening))
    await assert.rejects(send('respond','انتقل'),{status:409})
    await send('ready')
    assert.equal((await send('respond','كرة قدم')).stage,'prior')
    assert.equal((await send('respond','لا أعرف')).passage,exercises[mentor].text)
    await assert.rejects(send('ready'),{status:409})
  }
})
test('guided responses, progressive help, alternate inference and observable summary',async()=>{
  const {send}=setup(),quote='عند النافذة'
  await send('ready');await send('respond','لا أعرف')
  assert.equal((await send('respond','ملاحظة','باب البيت')).stage,'observation')
  await send('respond','لاحظت تكرار المكان',quote)
  assert.equal((await send('respond','أعطني الحل الكامل')).stage,'analysis')
  assert.equal((await send('respond','لاعب الكرة',quote)).stage,'analysis')
  const hint=await send('hint')
  assert.equal(hint.stage,'scaffold');assert.equal(hint.hintLevel,1)
  assert.equal((await send('hint')).hintLevel,2)
  assert.equal((await send('hint')).hintLevel,2)
  await send('respond','يبرز تقديم النافذة موضع الانتظار',quote)
  assert.equal((await send('respond','يبرز تقديم النافذة موضع الانتظار',quote)).stage,'inference')
  await send('respond','يوحي ذكر النافذة بترقب القادم',quote)
  await send('respond','يربط تكرار النافذة الحركة بالمكان',quote)
  const final=await send('respond','سأقارن موضع الشاهد في نص آخر')
  assert.equal(final.complete,true)
  assert.equal(final.summary.completed.length,8)
  assert.deepEqual(final.summary.evidence,[quote])
  assert.equal(final.summary.hintsUsed,2)
  await assert.rejects(send('hint'),{status:409})
})
test('an independent learner skips scaffolding; cancelled work is retryable and replay is owner-bound',async()=>{
  const {engine,send,input}=setup()
  const first=input('ready')
  await assert.rejects(engine.turn('other',first,signal),{status:403})
  const controller=new AbortController()
  const pending=engine.turn('qa',first,controller.signal);controller.abort()
  await assert.rejects(pending)
  assert.equal(engine.snapshot().revision,0)
  const accepted=await engine.turn('qa',first,signal)
  assert.deepEqual(await engine.turn('qa',first,signal),accepted)
  await assert.rejects(engine.turn('qa',{...first,text:'changed'},signal),{status:409})
  await send('respond','أعرف أثر الترتيب')
  await assert.rejects(engine.turn('qa',first,signal),{status:409})
  await send('respond','تكررت النافذة','النافذة')
  assert.equal((await send('respond','يدل تقديم النافذة على أهمية المكان','النافذة')).stage,'inference')
})

test('development scenarios distinguish an exact quote from a supported argument',async()=>{
  const {evaluateGuided}=await import('../scripts/evaluate-guided.mjs')
  const results=await evaluateGuided()
  assert.equal(results.length,36)
  for(const r of results){
    if(r.expectedStage!=='inference') assert.equal(r.actualStage,r.expectedStage,r.mentor+' '+r.category)
    if(r.category==='irrelevant-reason') assert.equal(r.quoted,true)
  }
  assert.ok(results.filter(r=>r.pass).length>=35)
})
