import test from 'node:test'
import assert from 'node:assert/strict'
import { assertLocalTrial, runTrial } from '../scripts/groq-live-trial.mjs'
import { mockProvider, modelId } from '../server/ai/providers.ts'
const env={JALEES_GROQ_TRIAL_CONFIRMED:'true',AI_PROVIDER:'groq',AI_LIVE:'true',AI_INTERNAL_TEST:'true',AI_ADULT_SYNTHETIC_TEST:'true',GROQ_MODEL:modelId,GROQ_API_KEY:'synthetic-placeholder'}

test('live launcher requires explicit local evidence confirmation and existing guards',()=>{
  assert.doesNotThrow(()=>assertLocalTrial(env))
  for(const patch of [{JALEES_GROQ_TRIAL_CONFIRMED:'false'},{CI:'true'},{NODE_ENV:'production'},{NODE_ENV:'test'},{AI_LIVE:'false'},{GROQ_API_KEY:''},{NODE_TLS_REJECT_UNAUTHORIZED:'0'},{GROQ_MODEL:'other'}])assert.throws(()=>assertLocalTrial({...env,...patch}))
})
test('fixed synthetic trial completes using scripted transport only and reports no raw messages',async()=>{
  let calls=0
  const result=await runTrial(async(messages,maxTokens,signal)=>{
    calls++
    const data=JSON.parse(messages[1].content)
    const draft=data.binding?{content:JSON.stringify({binding:data.binding,exercise:data.exercise,stage:data.stage,level:data.level,evidence:data.evidence,verdict:data.response.includes('بعيدة')?'unsupported':'accept'})}:await mockProvider(messages,maxTokens,signal)
    return {...draft,usage:{prompt_tokens:20,completion_tokens:8}}
  })
  // Conservative minute reservation may stop early; it must never exceed 10 or leak text.
  assert.ok(calls>0&&calls<=10)
  assert.equal(result.attempts,calls)
  assert.ok(result.cases.every(c=>c.passed))
  if(!result.validated)assert.equal(result.diagnostic,'provider_rate_limit')
  else assert.equal(result.cases.length,5)
  assert.ok(!JSON.stringify(result).includes('الباب الأزرق'))
})
test('trial stops on first transport error without retry or raw error disclosure',async()=>{
  let calls=0
  const result=await runTrial(async()=>{calls++;throw Error('private diagnostic')})
  assert.equal(result.validated,false)
  assert.equal(calls,1)
  assert.equal(result.attempts,1)
  assert.ok(!JSON.stringify(result).includes('private diagnostic'))
})
