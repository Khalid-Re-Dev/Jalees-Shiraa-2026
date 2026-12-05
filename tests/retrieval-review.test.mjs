import { fileURLToPath } from 'node:url'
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
  assert.ok(r.development.top1>=17)
  assert.equal(r.paraphrases.top1,21)
  assert.equal(r.mentorOpenings.top1,3)
  assert.ok(r.controls.every(c=>c.pass))
})

test('developer-authored Arabic retrieval regressions on the draft corpus', async () => {
  const {readCuration} = await import('../server/ai/curation.ts')
  const {routeGeneral} = await import('../server/ai/context.ts')
  const {entries} = await readCuration(fileURLToPath(new URL('../knowledge/',import.meta.url)))
  const search = createReviewSearch(entries.map(e=>({...e,metadata:e})))
  for(const [query,domain,id] of [
    ['كيف أراجع الصياغة إذا وردت عبارة مكررة؟','arabic-expression','revision-check'],
    ['هل يحتاج تفسير النص إلى شواهد تؤيد التأويل؟','literary-criticism','interpretation-evidence'],
    ['هل تشابه أواخر الأبيات في الكتابة يضمن اتفاق القافية؟','poetry','rhyme-consistency'],
    ['ما الروي في القافية؟','poetry','rhyme-intro'],
  ]){
    assert.equal(routeGeneral(query),domain,query)
    assert.equal(search(query,'general',0,1400,{mode:'general',domain,mentor:''}).chunks[0]?.id,id,query)
  }
})

test('host exercise selection revalidates visibility, budget and cache identity', () => {
  const scope={domain:'literature',mode:'majlis',mentor:'guide'}
  const item={lesson:'reading',stage:0,text:'مقطع تدريبي',metadata:{domain:'literature',modes:['majlis'],mentors:['guide']}}
  const search=createReviewSearch(['a','b'].map(id=>({...item,id})))
  const find=(id,s=scope,lesson='reading',stage=0,budget=1400)=>search('ماذا نلاحظ؟',lesson,stage,budget,s,id).chunks.map(c=>c.id)
  assert.deepEqual(find('a'),['a'])
  assert.deepEqual(find('b'),['b'])
  for(const result of [find('c'),find('a',{...scope,mentor:'other'}),find('a',{...scope,domain:'grammar'}),
    find('a',{...scope,mode:'general',mentor:''}),find('a',scope,'other'),find('a',scope,'reading',1),
    find('a',scope,'reading',0,1),find(undefined)]) assert.deepEqual(result,[])
  assert.deepEqual(search('b','reading',0,1400,scope).chunks,[])
})
