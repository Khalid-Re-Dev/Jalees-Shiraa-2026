import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { auditCuration,readCuration,parseSources,parseEntry,parseReviews,curate,reviewDigest } from '../server/ai/curation.ts'
const root=fileURLToPath(new URL('../knowledge/',import.meta.url))
const source={id:'test-source',title:'اختبار',author:'مؤلف اصطناعي',url:'https://example.org/source',domains:['grammar'],mentors:[],edition:'test edition',rights:{basis:'synthetic unit test only',evidence:'fixture',reviewer:'rights-fixture',reviewedOn:'2026-12-01'},status:'cleared'}
const header={id:'test-entry',sourceId:source.id,locator:'fixture section',version:'1',domain:'grammar',lesson:'general',stage:0,modes:['general'],mentors:[],status:'reviewed'}
const text='حضر الطالب.'
const entry=(change={},body=text)=>parseEntry('---\n'+JSON.stringify({...header,...change})+'\n---\n'+body)
const registry=(s=source)=>parseSources({schemaVersion:1,sources:[s]})
const review=(e,s=source)=>parseReviews({schemaVersion:1,entries:[{entryId:e.id,digest:reviewDigest(e,s),reviewer:'fixture-reviewer',reviewedOn:'2026-12-01',status:'approved'}]})
test('repository knowledge audit lists eight candidates and twenty-four drafts with no real approved material',async()=>{
  const r=await auditCuration(root)
  assert.deepEqual({sources:r.sources,drafts:r.drafts,approved:r.approved,index:r.index},{sources:8,drafts:24,approved:0,index:null})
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

test('authored knowledge drafts cover all domains and mentors, with separate reference notes and evaluation rubrics',async()=>{
  const {entries,sources,reviews}=await readCuration(root)
  const notes=JSON.parse(await readFile(new URL('../knowledge/editorial-notes.json',import.meta.url),'utf8'))
  const evaluation=JSON.parse(await readFile(new URL('../knowledge/evaluation/curated-draft-cases.json',import.meta.url),'utf8'))
  assert.equal(notes.entries.length,24)
  assert.equal(evaluation.cases.length,24)
  assert.equal(evaluation.status,'draft-not-run')
  assert.equal(reviews.size,0)
  assert.ok([...sources.values()].every(s=>s.status==='candidate'))
  const general=entries.filter(e=>e.modes.includes('general'))
  const majlis=entries.filter(e=>e.modes.includes('majlis'))
  assert.equal(general.length,21)
  assert.equal(new Set(general.map(e=>e.domain)).size,7)
  assert.equal(majlis.length,3)
  assert.equal(new Set(majlis.flatMap(e=>e.mentors)).size,3)
  for(const e of entries){
    assert.equal(e.status,'draft')
    assert.ok(e.text.length>80)
    assert.equal(e.sourceId,'jalees-project')
    assert.equal(e.supportingReference.verifiedLocator,null)
    assert.equal(e.contentKind,e.mentors.length?'authored-exercise':'authored-explanation')
    assert.equal(notes.entries.filter(n=>n.entryId===e.id&&n.sourceId===e.supportingReference.id&&n.scientificReview==='pending'&&!n.editionVerified&&!n.rightsReviewed).length,1)
    assert.equal(evaluation.cases.filter(c=>c.expectedEntry===e.id&&c.domain===e.domain&&c.mode===e.modes[0]&&c.mentor===(e.mentors[0]??'')).length,1)
  }
})

test('project-authored text and its supporting book have independent provenance gates',async()=>{
  const {entries,sources}=await readCuration(root)
  const draft=entries[0],book=sources.get(draft.supportingReference.id)
  assert.throws(()=>curate([{...draft,status:'reviewed'}],sources,new Map()),/Unknown or out-of-scope source/)
  const origin={...source,id:'jalees-project',domains:[draft.domain]}
  const reference={...book,status:'cleared',rights:source.rights,edition:'synthetic fixture edition'}
  const reviewed={...draft,status:'reviewed',supportingReference:{id:book.id,verifiedLocator:'fixture locator'}}
  const records=parseSources({schemaVersion:1,sources:[origin,reference]})
  const manifest=parseReviews({schemaVersion:1,entries:[{entryId:draft.id,digest:reviewDigest(reviewed,origin,reference),
    reviewer:'fixture',reviewedOn:'2026-12-01',status:'approved'}]})
  const item=curate([reviewed],records,manifest).citations[0]
  assert.equal(item.sourceId,origin.id)
  assert.equal(item.author,origin.author)
  assert.equal(item.supportingReference.id,reference.id)
  assert.throws(()=>curate([reviewed],new Map([...records,[reference.id,{...reference,title:'changed'}]]),manifest),/stale/)
})
