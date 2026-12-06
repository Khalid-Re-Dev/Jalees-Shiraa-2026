import test from 'node:test'
import assert from 'node:assert/strict'
import { createGroqTrialProvider } from '../server/ai/groq-trial.ts'
import { chatProvider, modelId } from '../server/ai/http.ts'
import { configuredProvider, mockProvider } from '../server/ai/providers.ts'

const endpoint = 'https://api.groq.com/openai/v1/chat/completions'
const messages = [{role:'system',content:'Synthetic QA only'},{role:'user',content:'{"sample":"نص تجريبي"}'}]
const signal = () => new AbortController().signal
const valid = () => ({content:'{"approved":true}',usage:{prompt_tokens:20,completion_tokens:8}})
const rejected = (diagnostic) => error => error.diagnostic === diagnostic

test('existing Groq HTTP contract is reused with fixed host and model, no redirect and one bounded call', async t => {
  let count = 0
  t.mock.method(globalThis,'fetch', async (url,init) => {
    count++
    assert.equal(url,endpoint)
    assert.equal(init.redirect,'error')
    assert.equal(init.method,'POST')
    assert.equal(init.headers.authorization,'Bearer synthetic-test-only')
    const body = JSON.parse(init.body)
    assert.equal(body.model,modelId)
    assert.equal(body.max_completion_tokens,32)
    assert.equal(body.stream,false)
    assert.deepEqual(body.response_format,{type:'json_object'})
    assert.deepEqual(body.messages,messages)
    return Response.json({choices:[{finish_reason:'stop',message:{content:'{"approved":true}'}}],usage:{prompt_tokens:20,completion_tokens:8}})
  })
  const provider = createGroqTrialProvider(chatProvider({endpoint,model:modelId,apiKey:'synthetic-test-only'}),1)
  assert.deepEqual(await provider(messages,32,signal()),valid())
  await assert.rejects(provider(messages,32,signal()),rejected('provider_rate_limit'))
  assert.equal(count,1)
  assert.throws(()=>chatProvider({endpoint:'https://example.invalid/',model:modelId,apiKey:'synthetic-test-only'}))
  assert.throws(()=>chatProvider({endpoint,model:'other',apiKey:'synthetic-test-only'}))
})

test('trial rejects parallel requests and counts attempts before transport', async () => {
  let count = 0, release
  const entered = new Promise(resolve => {release = resolve})
  let finish
  const wait = new Promise(resolve => {finish = resolve})
  const provider = createGroqTrialProvider(async()=>{count++;release();await wait;return valid()},2)
  const first = provider(messages,32,signal())
  await entered
  await assert.rejects(provider(messages,32,signal()),rejected('provider_rate_limit'))
  finish()
  assert.deepEqual(await first,valid())
  assert.deepEqual(await provider(messages,32,signal()),valid())
  await assert.rejects(provider(messages,32,signal()),rejected('provider_rate_limit'))
  assert.equal(count,2)
  for (const n of [0,11,1.5,NaN]) assert.throws(()=>createGroqTrialProvider(async()=>valid(),n))
})

test('quota, malformed output, missing usage and excessive reported usage stop the run without retry', async t => {
  for(const [status,payload,diagnostic] of [
    [429,{error:{message:'not returned'}},'provider_rate_limit'],
    [200,{choices:[{finish_reason:'length',message:{content:'{}'}}]},'invalid_generation'],
    [200,{choices:[{finish_reason:'stop',message:{content:'{}'}}]},'invalid_generation'],
    [200,{choices:[{finish_reason:'stop',message:{content:'{}'}}],usage:{prompt_tokens:20,completion_tokens:33}},'invalid_generation'],
    [200,{choices:[{finish_reason:'stop',message:{content:' '.repeat(4097)}}],usage:{prompt_tokens:20,completion_tokens:8}},'invalid_generation'],
  ]) {
    let count=0
    const mock = t.mock.method(globalThis,'fetch',async()=>{count++;return Response.json(payload,{status})})
    const provider=createGroqTrialProvider(chatProvider({endpoint,model:modelId,apiKey:'synthetic-test-only'}))
    await assert.rejects(provider(messages,32,signal()),rejected(diagnostic))
    await assert.rejects(provider(messages,32,signal()),rejected('provider_rate_limit'))
    assert.equal(count,1)
    mock.mock.restore()
  }
})

test('pre-aborted and oversized requests never reach transport; deployed configuration stays mock-only', async () => {
  let count=0
  const provider=createGroqTrialProvider(async()=>{count++;return valid()})
  const controller=new AbortController();controller.abort()
  await assert.rejects(provider(messages,32,controller.signal),rejected('cancelled'))
  await assert.rejects(provider([{role:'system',content:'x'.repeat(4097)},messages[1]],32,signal()))
  assert.equal(count,0)
  assert.equal(configuredProvider({}),mockProvider)
  const flags={AI_PROVIDER:'groq',AI_LIVE:'true',AI_ADULT_SYNTHETIC_TEST:'true',AI_INTERNAL_TEST:'true',GROQ_MODEL:modelId,GROQ_API_KEY:'synthetic-test-only'}
  for (const env of [{CI:'true'},{NODE_ENV:'test'},{NODE_ENV:'production'},{AI_INTERNAL_TEST:'false'}])
    assert.throws(()=>configuredProvider({...flags,...env}))
})
