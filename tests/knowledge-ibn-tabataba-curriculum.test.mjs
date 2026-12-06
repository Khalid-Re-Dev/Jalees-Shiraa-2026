import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { auditCuration,readCuration } from '../server/ai/curation.ts'
const root=fileURLToPath(new URL('../knowledge/',import.meta.url))
const load=async name=>JSON.parse(await readFile(new URL('../knowledge/evaluation/'+name,import.meta.url),'utf8'))
test('Ibn Tabataba drafts preserve unresolved primary provenance and separate prosody support',async()=>{
  const d=await load('ibn-tabataba-curriculum-draft.json')
  const research=await load('source-research.json')
  const {sources,reviews}=await readCuration(root)
  assert.equal(d.schemaVersion,1);assert.equal(d.status,'draft')
  assert.equal(d.purpose,'offline-editorial-only');assert.equal(d.mentor,'ibn-tabataba')
  assert.equal(d.units.length,5);assert.equal(new Set(d.units.map(x=>x.id)).size,5)
  assert.equal(research.sources.find(r=>r.sourceId==='iyar-al-shir').access,'text-inspected')
  for(const u of d.units){
    assert.ok(u.title.trim()&&u.concept.trim()&&u.source.relation.trim())
    assert.equal(u.source.id,'iyar-al-shir');assert.equal(sources.get(u.source.id).status,'candidate')
    const linked={'composition-coherence':'composition-transitions','word-meaning-fit':'word-meaning-fit','critical-judgment':'word-meaning-fit'}[u.id]
    if(linked){
      assert.equal(u.source.status,'text-inspected');assert.equal(u.source.locatorId,linked)
      assert.equal(u.source.leadUrl,null)
      assert.ok(research.sources.find(r=>r.sourceId==='iyar-al-shir').locators.some(l=>l.id===linked))
    }else{
      assert.equal(u.source.status,'search-lead-only');assert.equal(u.source.locatorId,null)
      assert.equal(new URL(u.source.leadUrl).protocol,'https:')
    }
    if(u.id==='rhythm-versus-meter'){
      const s=u.supplement
      assert.equal(s.id,'mizan-al-dhahab');assert.equal(sources.get(s.id).status,'candidate')
      assert.equal(s.status,'text-inspected');assert.ok(s.relation.trim())
      assert.ok(research.sources.find(r=>r.sourceId===s.id).locators.some(l=>l.id===s.locatorId))
    }else assert.equal(u.supplement,null)
    assert.deepEqual(u.exercises.map(e=>e.level),['foundation','advanced'])
    for(const e of u.exercises){
      assert.equal(e.passageKind,'authored-prose')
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
