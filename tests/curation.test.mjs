import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { auditCuration,parseSources,parseEntry,parseReviews,curate,reviewDigest } from '../server/ai/curation.ts'
const root=fileURLToPath(new URL('../knowledge/',import.meta.url))
const source={id:'test-source',title:'اختبار',author:'مؤلف اصطناعي',url:'https://example.org/source',domains:['grammar'],mentors:[],edition:'test edition',rights:{basis:'synthetic unit test only',evidence:'fixture',reviewer:'rights-fixture',reviewedOn:'2026-12-01'},status:'cleared'}
const header={id:'test-entry',sourceId:source.id,locator:'fixture section',version:'1',domain:'grammar',lesson:'general',stage:0,modes:['general'],mentors:[],status:'reviewed'}
const text='حضر الطالب.'
const entry=(change={},body=text)=>parseEntry('---\n'+JSON.stringify({...header,...change})+'\n---\n'+body)
const registry=(s=source)=>parseSources({schemaVersion:1,sources:[s]})
const review=(e,s=source)=>parseReviews({schemaVersion:1,entries:[{entryId:e.id,digest:reviewDigest(e,s),reviewer:'fixture-reviewer',reviewedOn:'2026-12-01',status:'approved'}]})
test('repository knowledge audit lists eight candidates and ten drafts with no real approved material',async()=>{
  const r=await auditCuration(root)
  assert.deepEqual({sources:r.sources,drafts:r.drafts,approved:r.approved,index:r.index},{sources:8,drafts:10,approved:0,index:null})
})
test('curation denies missing rights, missing review and stale text or visibility',()=>{
  const e=entry(),r=review(e)
  assert.throws(()=>curate([e],registry(),new Map()),/Missing or stale/)
  assert.throws(()=>curate([e],registry({...source,status:'candidate',edition:null,rights:null}),r),/Missing or stale/)
  assert.throws(()=>curate([entry({},'حضر المعلم.')],registry(),r),/Missing or stale/)
  assert.throws(()=>curate([entry({stage:1})],registry(),r),/Missing or stale/)
  assert.throws(()=>curate([entry()],registry({...source,edition:'changed edition'}),r),/Missing or stale/)
  assert.throws(()=>curate([entry({status:'draft'})],registry(),r),/Draft has approval/)
})
test('curation builds only reviewed rights-cleared records and separates citation metadata',()=>{
  const e=entry(),r=curate([e],registry(),review(e))
  assert.equal(r.approved,1)
  assert.equal(r.index.chunks[0].metadata.synthetic,false)
  assert.equal(r.index.chunks[0].text,text)
  assert.equal(r.citations[0].locator,header.locator)
  assert.throws(()=>curate([e,e],registry(),review(e)),/Duplicate/)
})
test('curation rejects invalid metadata, oversized passages, scope leakage and orphan approvals',()=>{
  assert.throws(()=>entry({stage:4}))
  assert.throws(()=>entry({},'س'.repeat(1500)))
  assert.throws(()=>entry({modes:['majlis'],mentors:[]}))
  assert.throws(()=>registry({...source,rights:null}))
  assert.throws(()=>registry({...source,url:'http://example.org'}))
  const e=entry()
  assert.throws(()=>curate([entry({domain:'literature'})],registry(),new Map()),/out-of-scope/)
  assert.throws(()=>curate([],registry(),review(e)),/Orphan/)
})
