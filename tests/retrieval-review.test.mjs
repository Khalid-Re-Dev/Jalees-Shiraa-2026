import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp,writeFile,rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build,loadIndex,createReviewSearch } from '../server/ai/retrieval.ts'
import { evaluateRetrieval } from '../scripts/evaluate-retrieval.mjs'

test('review search uses the same scoped scoring and budget as a validated runtime index without creating an approved draft artifact',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'jalees-review-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const metadata={provenance:'unit fixture',reviewer:'fixture',rights:'synthetic test',version:'1',synthetic:true,
    domain:'literature',modes:['general'],mentors:[]}
  const chunks=[{id:'one',text:'النهر يجري بين الأشجار.',lesson:'test',stage:0,approved:true,metadata},
    {id:'two',text:'تتحرك أوراق الأشجار.',lesson:'test',stage:0,approved:true,metadata}]
  const path=join(dir,'index.json')
  await writeFile(path,JSON.stringify(build(chunks)))
  const runtime=loadIndex(path)
  const drafts=chunks.map(({id,text,lesson,stage,metadata})=>({id,text,lesson,stage,metadata}))
  const review=createReviewSearch(drafts)
  for(const q of ['النهر','الأشجار','مجهول']){
    for(const budget of [1,1400]){
      const scope={mode:'general',domain:'literature',mentor:''}
      assert.deepEqual(review(q,'test',0,budget,scope).chunks,runtime.search(q,'test',0,budget,scope).chunks)
    }
  }
  assert.throws(()=>build(chunks.map(c=>({...c,approved:false}))),/Invalid reviewed chunk/)
  assert.equal(typeof review,'function')
})
test('offline review evaluates both development sets and mentor isolation without approving knowledge or calling providers',async()=>{
  const r=await evaluateRetrieval()
  assert.equal(r.entries,24)
  assert.equal(r.approved,0)
  assert.equal(r.development.total,21)
  assert.equal(r.paraphrases.total,21)
  assert.equal(r.mentorOpenings.total,3)
  assert.equal(r.controls.length,5)
  assert.equal(r.scopeViolations,0)
  assert.equal(r.budgetViolations,0)
  assert.equal(r.isolationChecks,15)
  assert.equal(r.providerCalls,0)
  assert.ok(r.development.top1<=r.development.total)
  assert.ok(r.paraphrases.top1<=r.paraphrases.total)
  assert.ok(r.controls.find(c=>c.id==='explicit-injection').pass)
})
