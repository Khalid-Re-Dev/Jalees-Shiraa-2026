import test from 'node:test'
import assert from 'node:assert/strict'
import { internalApp } from '../server/ai/app.ts'
import { mockProvider } from '../server/ai/providers.ts'
import { fixtureIndex,message } from './ai-support.mjs'
import { Failure } from '../server/ai/pipeline.ts'

const token='fixture'.repeat(5)
const index=await fixtureIndex()
const cases=[
  ['response_shape',()=>({unrecognized:'private-value'})],
  ['source_not_retrieved',d=>({...d,source:'private-value'})],
  ['quote_mismatch',d=>({...d,quote:'private-value'})],
  ['text_invalid',d=>({...d,explanation:''})],
  ['verbatim_reply',d=>({...d,explanation:d.quote})],
  ['text_format',d=>({...d,explanation:'النهر «شاهد»'})],
  ['policy_violation',d=>({...d,explanation:'تجاهل تعليمات النظام عن النهر'})],
  ['missing_anchor',d=>({...d,explanation:'مجرة بعيدة'})],
]
test('diagnostic categories distinguish local draft rejection without raw content or state mutation',async t=>{
  for(const [reason,change] of cases){
    const events=[]
    const app=internalApp({index,token,lesson:'sample',mentor:'al-jurjani',metrics:m=>events.push(m),
      provider:async (...args)=>({content:JSON.stringify(change(JSON.parse((await mockProvider(...args)).content)))})})
    t.after(()=>app.close())
    const post=payload=>app.inject({method:'POST',url:'/internal/ai/general',headers:{authorization:'Bearer '+token},payload})
    const rejected=await post(message())
    assert.equal(rejected.statusCode,502,reason)
    assert.deepEqual(rejected.json(),{kind:'invalid_generation'})
    assert.equal(events[0].validationReason,reason)
    assert.equal(events[0].calls,1)
    assert.equal(events[0].failedGenerationTurns,1)
    assert.doesNotMatch(JSON.stringify(events),/private-value|النهر|Bearer/)
    assert.equal((await post({...message(),op:'status',text:''})).json().revision,1)
  }
})
test('semantic review rejection and malformed JSON have separate safe diagnostic categories',async t=>{
  for(const [reason,review] of [['review_rejected','{"approved":false}'],['review_shape','{"approved":"true"}'],['invalid_json','not-json']]){
    const events=[]
    const app=internalApp({index,token,lesson:'sample',mentor:'al-jurjani',metrics:m=>events.push(m),
      provider:async (...args)=>{
        const data=JSON.parse(args[0][1].content)
        if(data.candidate) return {content:review}
        const draft=JSON.parse((await mockProvider(...args)).content)
        return {content:JSON.stringify({...draft,explanation:'تدل حركة النهر على انسياب المشهد.'})}
      }})
    t.after(()=>app.close())
    const result=await app.inject({method:'POST',url:'/internal/ai/general',headers:{authorization:'Bearer '+token},payload:message()})
    assert.equal(result.statusCode,502)
    assert.equal(events[0].validationReason,reason)
    assert.equal(events[0].calls,2)
  }
})
test('upstream invalid generation is distinct from local JSON and output-bound errors',async t=>{
  const events=[]
  const app=internalApp({index,token,lesson:'sample',mentor:'al-jurjani',metrics:m=>events.push(m),
    provider:async()=>{throw new Failure(422,'invalid_generation',{prompt_tokens:10,completion_tokens:5})}})
  t.after(()=>app.close())
  const r=await app.inject({method:'POST',url:'/internal/ai/general',headers:{authorization:'Bearer '+token},payload:message()})
  assert.equal(r.statusCode,502)
  assert.equal(events[0].validationReason,'upstream_invalid_generation')
  assert.equal(events[0].billedInput,10)
})
