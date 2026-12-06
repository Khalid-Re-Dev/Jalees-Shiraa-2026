import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { auditCuration,readCuration } from '../server/ai/curation.ts'
const root=fileURLToPath(new URL('../knowledge/',import.meta.url))
const load=async name=>JSON.parse(await readFile(new URL('../knowledge/evaluation/'+name,import.meta.url),'utf8'))
test('Jahiz editorial curriculum has two levels, literal evidence and pending provenance',async()=>{
  const d=await load('jahiz-curriculum-draft.json')
  const research=await load('source-research.json')
  const {sources,reviews}=await readCuration(root)
  assert.equal(d.schemaVersion,1);assert.equal(d.status,'draft')
  assert.equal(d.purpose,'offline-editorial-only');assert.equal(d.mentor,'al-jahiz')
  assert.equal(d.units.length,5);assert.equal(new Set(d.units.map(x=>x.id)).size,5)
  const ref=research.sources.find(r=>r.sourceId==='al-bayan')
  for(const u of d.units){
    assert.ok(u.title.trim()&&u.concept.trim()&&u.source.relation.trim())
    assert.equal(u.source.id,'al-bayan');assert.equal(sources.get(u.source.id).status,'candidate')
    assert.equal(u.source.status,'text-inspected')
    assert.ok(ref.locators.some(l=>l.id===u.source.locatorId))
    assert.deepEqual(u.exercises.map(e=>e.level),['foundation','advanced'])
    for(const e of u.exercises){
      for(const k of ['passage','question','transfer'])assert.ok(typeof e[k]==='string'&&e[k].trim())
      for(const k of ['evidence','accepted','partial','misconceptions','hints']){
        assert.ok(Array.isArray(e[k])&&e[k].length&&e[k].every(x=>typeof x==='string'&&x.trim()))
        assert.equal(new Set(e[k]).size,e[k].length)
      }
      for(const quote of e.evidence)assert.ok(e.passage.includes(quote),'literal evidence must occur in exercise')
      assert.ok(e.accepted.length>=2);assert.equal(e.hints.length,2)
      assert.ok(e.misconceptions.length>=2)
      assert.ok(!e.hints.some(h=>e.accepted.includes(h)))
    }
  }
  assert.equal(reviews.size,0)
  const audit=await auditCuration(root)
  assert.equal(audit.approved,0);assert.equal(audit.index,null);assert.equal(audit.drafts,24)
})
