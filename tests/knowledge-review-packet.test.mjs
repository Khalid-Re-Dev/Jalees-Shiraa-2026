import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp,rm,readdir,readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildReviewPacket,renderReviewDocuments,validateReviewDecisions,writeReviewPacket } from '../scripts/prepare-review-packet.mjs'

test('review packet binds nine rights/source records, 56 materials and 80 unlabeled responses',async()=>{
  const p=await buildReviewPacket()
  assert.deepEqual(p,await buildReviewPacket())
  assert.equal(p.sourceRows.length,9)
  assert.equal(p.sourceRows.filter(r=>r.id==='jalees-project').length,1)
  assert.equal(p.contentRows.length,56)
  assert.equal(p.challenge.length,16)
  const responses=p.challenge.flatMap(c=>c.responses)
  assert.equal(responses.length,80)
  assert.equal(new Set(responses.map(r=>r.id)).size,80)
  assert.ok(responses.every(r=>Object.keys(r).sort().join() === 'digest,evidence,id,text'))
  for(const c of p.challenge)assert.ok(c.responses.every(r=>c.passage.includes(r.evidence)))
  for(const t of Object.values(p.templates)){
    assert.ok(t.rows.every(r=>r.decision==='pending'&&/^[a-f0-9]{64}$/.test(r.digest)))
    assert.equal(validateReviewDecisions(t,t).runtimeApproval,false)
  }
  const docs=renderReviewDocuments(p)
  assert.ok(docs['02-content-ar.md'].includes('إجابات مقبولة مقترحة'))
  assert.ok(!docs['03-challenge-unlabeled-ar.md'].includes('إجابات مقبولة مقترحة'))
  assert.ok(!JSON.stringify(p.challenge).includes('"expected":'))
})
test('review form validation rejects stale, duplicate, missing and incomplete records without granting approval',async()=>{
  const {templates}=await buildReviewPacket()
  const t=templates.content
  const edit=fn=>{const d=structuredClone(t);fn(d);return d}
  for(const input of [
    edit(d=>{d.rows[0].digest='0'.repeat(64)}),
    edit(d=>{d.rows[1]=structuredClone(d.rows[0])}),
    edit(d=>{d.rows.pop()}),
    edit(d=>{d.rows[0].decision='approve'}),
    edit(d=>{d.rows[0].reviewer='fake'}),
    edit(d=>{d.rows[0].decision='accept'})
  ])assert.throws(()=>validateReviewDecisions(t,input))
  const valid=edit(d=>Object.assign(d.rows[0],{decision:'approve',reviewer:'synthetic-fixture',reviewedOn:'2026-12-06',rationale:'Test record only',verification:'Synthetic evidence; no actual clearance'}))
  assert.equal(validateReviewDecisions(t,valid).counts.approve,1)
  assert.equal(validateReviewDecisions(t,valid).runtimeApproval,false)
  valid.rows[0].reviewedOn='2026-02-30'
  assert.throws(()=>validateReviewDecisions(t,valid))
})
test('review package writes seven draft files once and refuses overwrite',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'jalees-review-packet-'))
  const dest=join(dir,'packet')
  try{
    assert.deepEqual(await writeReviewPacket(dest),{sources:9,content:56,responses:80,approved:0})
    assert.equal((await readdir(dest)).length,7)
    const data=JSON.parse(await readFile(join(dest,'challenge-decisions.json'),'utf8'))
    assert.equal(data.rows.length,80)
    assert.ok(data.rows.every(r=>r.decision==='pending'))
    await assert.rejects(writeReviewPacket(dest),{code:'EEXIST'})
  }finally{await rm(dir,{recursive:true,force:true})}
})
