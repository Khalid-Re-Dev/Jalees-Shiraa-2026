import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { readCuration,auditCuration } from '../server/ai/curation.ts'
const root=fileURLToPath(new URL('../knowledge/',import.meta.url))
const json=async name=>JSON.parse(await readFile(new URL('../knowledge/evaluation/'+name,import.meta.url),'utf8'))
test('AI-07A draft rubrics bind exact existing mentor exercise passages and stay outside runtime index',async()=>{
  const {entries,sources,reviews}=await readCuration(root)
  const d=await json('mentor-rubrics-draft.json')
  assert.equal(d.schemaVersion,1);assert.equal(d.status,'draft')
  assert.equal(d.purpose,'offline-editorial-review-only')
  assert.equal(d.entries.length,3)
  assert.equal(new Set(d.entries.map(x=>x.mentor)).size,3)
  for(const r of d.entries){
    const e=entries.find(x=>x.id===r.entryId)
    assert.ok(e);assert.equal(e.status,'draft');assert.equal(e.contentKind,'authored-exercise')
    assert.deepEqual(e.mentors,[r.mentor]);assert.deepEqual(e.modes,['majlis'])
    assert.equal(e.supportingReference.id,r.referenceId)
    assert.equal(sources.get(r.referenceId).status,'candidate')
    assert.ok(!reviews.has(r.entryId))
    for(const k of ['objective','question','reflection'])assert.ok(typeof r[k]==='string'&&r[k].trim())
    for(const k of ['evidence','accepted','partial','misconceptions','hints']){
      assert.ok(Array.isArray(r[k])&&r[k].length>0&&r[k].every(x=>typeof x==='string'&&x.trim()))
      assert.equal(new Set(r[k]).size,r[k].length)
    }
    for(const quote of r.evidence)assert.ok(e.text.includes(quote),'Evidence must match the authored exercise verbatim')
    assert.ok(r.hints.length===2&&r.accepted.length>=2)
  }
  const audit=await auditCuration(root)
  assert.equal(audit.approved,0);assert.equal(audit.index,null)
})
test('observed UX acceptance cases are explicitly unapproved offline review material',async()=>{
  const d=await json('observed-ux-cases-draft.json')
  assert.equal(d.schemaVersion,1);assert.equal(d.status,'draft');assert.equal(d.purpose,'offline-human-review-only')
  assert.equal(d.cases.length,6);assert.equal(new Set(d.cases.map(x=>x.id)).size,d.cases.length)
  for(const c of d.cases)assert.ok(c.prompt.trim()&&c.expectedBehavior.trim())
})
