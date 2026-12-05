import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from '../server/ai/retrieval.mjs'
import { createPipeline, session } from '../server/ai/pipeline.mjs'
import { fixtureIndex, mock, message } from './ai-support.mjs'

const index = await fixtureIndex()
function setup(overrides = {}) {
  const events = []
  const state = session('a','sample')
  const handle = createPipeline({ index, provider:mock, policy:() => ({ allow:true }),
    metrics:event => events.push(event), ...overrides })
  const send = (request, principal = 'a') => handle({ principal, state, request })
  return { events,state,send }
}
test('reviewed Arabic evidence, scope, normalization, expansion, budget and warm cache', () => {
  assert.throws(() => build([{ approved:false }]))
  for (const [query,stage,id] of [['النهر',0,'river'],['الأغصان',0,'wind'],['لفظ',1,'word']]) {
    const r = index.search(query,'sample',stage,512)
    assert.equal(r.chunks[0]?.id,id)
    assert.equal(index.search(query,'sample',stage,512).hit,true)
  }
  assert.match(index.search('النهر','sample',0,512).chunks[0].text,/النَّهْرُ/)
  for (const args of [['النهر','other',0,512],['النهر','sample',1,512],['النهر','sample',0,1]])
    assert.deepEqual(index.search(...args).chunks,[])
})
test('fast path runs gates, standard uses one call, replay is session-scoped',async () => {
  const f = setup()
  await assert.rejects(f.send(message(),'b'),{ status:403 })
  await f.send({ ...message(), op:'status', text:'' })
  assert.equal(f.events.at(-1).calls,0)
  const first = await f.send(message(1))
  assert.deepEqual(await f.send(message(1)),first)
  assert.deepEqual(f.events.slice(-2).map(m => m.calls),[1,0])
  await assert.rejects(f.send(message(1,'different')),{ status:409 })
  assert.equal(f.state.revision,2)
  const denied = setup({ policy:() => ({ allow:false }) })
  await assert.rejects(denied.send({ ...message(), op:'status', text:'' }),{ status:403 })
})
test('invalid source, fabricated quote, premature advancement and malformed output stay local',async () => {
  for (const bad of ['no json',JSON.stringify({source:'wind',quote:'x',next:0}),
    JSON.stringify({source:'river',quote:'النهر',next:0})]) {
    const f = setup({ provider:async () => ({ content:bad }) })
    assert.equal((await f.send(message())).source,undefined)
    assert.equal(f.events[0].outcome,'fallback')
  }
  const advance = async messages => {
    const d = JSON.parse(messages[1].content)
    return { content:JSON.stringify(d.candidate ? {approved:true} :
      {source:d.sources[0].id,quote:d.sources[0].text,next:1}) }
  }
  const denied = setup({provider:advance})
  assert.equal((await denied.send(message())).stage,0)
  const valid = setup({provider:advance,policy:() => ({allow:true,advance:true,evidence:'النهر',passage:'يعبر النهر بين الأشجار'})})
  assert.equal((await valid.send(message(0,'أجد أن النهر يربط بين صور المشهد'))).stage,1)
  assert.equal(valid.events[0].calls,2)
})
test('concurrent, overdue, excessive and cancelled requests cannot commit',async () => {
  let release
  const f = setup({ provider:msgs => new Promise(resolve => { release = () => resolve(mock(msgs)) }) })
  const pending = f.send(message())
  await assert.rejects(f.send(message()),{ status:409 })
  await new Promise(resolve => setImmediate(resolve))
  release()
  await pending
  const slow = setup({timeout:5,provider:() => new Promise(r => setTimeout(r,25))})
  await assert.rejects(slow.send(message()))
  assert.equal(slow.state.revision,0)
  const limited = setup({perMinute:1})
  await limited.send(message())
  await assert.rejects(limited.send(message(1)),{status:429})
  await assert.rejects(setup({inputBudget:20}).send(message()),{status:413})
})

test('uncertain review, missing evidence and out-of-corpus messages preserve stage', async () => {
  const f = setup({policy:() => ({allow:true,review:true}),
    provider:msgs => JSON.parse(msgs[1].content).candidate ?
      {content:'{"approved":false}'} : mock(msgs)})
  const reply = await f.send(message())
  assert.equal(reply.source,undefined)
  assert.equal(reply.stage,0)
  assert.equal(f.events[0].calls,2)
  const missing = await f.send(message(1,'مجرة'))
  assert.equal(missing.source,undefined)
  assert.equal(f.events[1].calls,0)
})

test('aborted, oversized and cross-session inputs cannot expose a previous reply', async () => {
  const a = setup()
  await a.send(message())
  await assert.rejects(a.send(message(),'b'),{status:403})
  await assert.rejects(a.send(message(1,'ن'.repeat(5000))),{status:400})
  const state = session('b','sample')
  const handle = createPipeline({index,provider:mock,policy:() => ({allow:true})})
  await assert.rejects(handle({principal:'b',state,request:message(),signal:AbortSignal.abort()}))
  assert.equal(state.revision,0)
  assert.equal(state.recent.size,0)
})

test('replacing the corpus invalidates warmed results and a one-entry cache evicts', async () => {
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { loadIndex } = await import('../server/ai/retrieval.mjs')
  const dir = await mkdtemp(join(tmpdir(),'arvp-version-'))
  try {
    const file = join(dir,'index.json')
    const chunk = {id:'river',stage:0,approved:true,lesson:'sample',text:'النهر بين جبلين'}
    await writeFile(file, JSON.stringify(build([chunk])))
    const first = loadIndex(file,1)
    first.search('النهر','sample',0,500)
    first.search('جبلين','sample',0,500)
    assert.equal(first.search('النهر','sample',0,500).hit,false)
    await writeFile(file, JSON.stringify(build([{...chunk,text:'النهر بين شجرتين'}])))
    const second = loadIndex(file,1)
    assert.notEqual(second.version, first.version)
    const fresh = second.search('النهر','sample',0,500)
    assert.equal(fresh.hit,false)
    assert.equal(fresh.chunks[0].text,'النهر بين شجرتين')
  } finally { await rm(dir,{recursive:true}) }
})

test('cached replies cannot survive a host exercise, lesson, scope or stage change',async()=>{
  for(const change of [{exerciseId:'different'},{lesson:'different'},{scope:{mode:'majlis',domain:'literature',mentor:'al-jahiz'}},{stage:1}]){
    const f=setup()
    assert.equal((await f.send(message())).source,'river')
    Object.assign(f.state,change)
    await assert.rejects(f.send(message()),{status:409})
    assert.equal(f.state.revision,1)
    assert.equal(f.events.at(-1).calls,0)
  }
})
