import test from 'node:test'
import assert from 'node:assert/strict'
import { durableTurn } from '../server/ai/checkpoint-repository.ts'
import { Failure } from '../server/ai/pipeline.ts'

const actor={subject:'00000000-0000-4000-8000-000000000001',sessionId:'00000000-0000-4000-8000-000000000002',expiresAt:Date.now()+60000}
const checkpoint={id:'00000000-0000-4000-8000-000000000003',epoch:'00000000-0000-4000-8000-000000000004',revision:0,
  kind:'general',stage:null,attempts:0,hints:0,complete:false,mentor:null,exercise:null,level:null,expiresAt:new Date(Date.now()+60000).toISOString()}
const projection={stage:null,attempts:0,hints:0,complete:false}

test('uncertain commit cannot publish from revision alone without exact receipt',async()=>{
  let begins=0,saves=0,cancels=0,workCalls=0
  const repository={
    async begin(){if(++begins===1)return {kind:'acquired',lease:'synthetic-lease'};throw new Failure(409)},
    async commit(){throw new Failure(503)},
    async list(){return [{...checkpoint,revision:1}]},
    async cancel(){cancels++}
  }
  await assert.rejects(durableTurn({repository,actor,checkpoint,revision:0,request:'r',payload:['synthetic'],
    signal:new AbortController().signal,verify:async()=>{},liveRevision:()=>0,
    work:async persist=>{workCalls++;await persist(projection);return 'original'},replay:async()=>assert.fail('unexpected replay'),saved:()=>saves++}),e=>e.status===503)
  assert.deepEqual({begins,saves,cancels,workCalls},{begins:2,saves:0,cancels:1,workCalls:1})
})

test('uncertain commit after local cancellation never recovers or publishes',async()=>{
  const controller=new AbortController()
  let reads=0,saves=0,cancels=0
  const repository={
    async begin(){return {kind:'acquired',lease:'synthetic-lease'}},
    async commit(){controller.abort(new Failure(403));throw new Failure(503)},
    async list(){reads++;return [{...checkpoint,revision:1}]},
    async cancel(){cancels++}
  }
  await assert.rejects(durableTurn({repository,actor,checkpoint,revision:0,request:'r',payload:['synthetic'],
    signal:controller.signal,verify:async()=>{},liveRevision:()=>0,
    work:async persist=>{await persist(projection);return 'original'},replay:async()=>assert.fail('unexpected replay'),saved:()=>saves++}),e=>e.status===503)
  assert.deepEqual({reads,saves,cancels},{reads:0,saves:0,cancels:1})
})
