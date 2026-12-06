import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile,mkdtemp,rm,access } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { exportCuration } from '../server/ai/curation.ts'
import { editorialQueue,fingerprint } from '../scripts/editorial-review.mjs'
const root=fileURLToPath(new URL('../knowledge/',import.meta.url))
const json=async n=>JSON.parse(await readFile(join(root,'evaluation',n),'utf8'))
test('editorial queue enumerates every reviewable item and binds pending research without approving it',async()=>{
  const q=await editorialQueue(root)
  assert.deepEqual(q,await editorialQueue(root))
  assert.equal(q.rows.length,56);assert.equal(q.curationDrafts,24)
  assert.equal(q.approved,0);assert.equal(q.exportReady,false)
  assert.equal(q.rows.filter(r=>r.kind==='curriculum-exercise').length,32)
  assert.equal(q.rows.filter(r=>r.reasons.includes('primary-locator-unresolved')).length,10)
  assert.ok(q.rows.every(r=>/^[a-f0-9]{64}$/.test(r.digest)&&r.reasons.includes('human-content-review-pending')))
  assert.equal(fingerprint({b:1,a:2}),fingerprint({a:2,b:1}))
  assert.notEqual(fingerprint({text:'أ'}),fingerprint({text:'ب'}))
  const dir=await mkdtemp(join(tmpdir(),'jalees-review-'))
  try{
    const path=join(dir,'unapproved-index.json')
    await assert.rejects(exportCuration(root,path),/No approved real knowledge/)
    await assert.rejects(access(path),{code:'ENOENT'})
  }finally{await rm(dir,{recursive:true,force:true})}
})
test('challenge covers all 16 units with unseen passages and diverse provisional labels',async()=>{
  const challenge=await json('curriculum-challenge-draft.json')
  assert.equal(challenge.status,'draft')
  const known=new Map()
  const passages=new Set()
  for(const file of ['jurjani-curriculum-draft.json','jahiz-curriculum-draft.json','ibn-tabataba-curriculum-draft.json']){
    const d=await json(file)
    for(const u of d.units){known.set(d.mentor+'/'+u.id,u);for(const e of u.exercises)passages.add(e.passage)}
  }
  const seen=new Set(),ids=new Set()
  for(const c of challenge.cases){
    const key=c.mentor+'/'+c.unitId,u=known.get(key)
    assert.ok(u&&!seen.has(key)&&!ids.has(c.id));seen.add(key);ids.add(c.id)
    assert.ok(u.exercises.some(e=>e.level===c.level))
    assert.equal(c.passageKind,'authored-prose')
    assert.ok(c.question.trim()&&c.passage.trim()&&!passages.has(c.passage))
    passages.add(c.passage)
    assert.deepEqual(c.responses.map(r=>r.expected),['accept','accept','partial','misconception','unsupported'])
    assert.equal(new Set(c.responses.map(r=>r.text)).size,5)
    for(const r of c.responses){assert.ok(r.text.trim()&&r.evidence.trim()&&c.passage.includes(r.evidence))}
    for(const e of u.exercises)for(const r of c.responses)assert.ok(!e.accepted.includes(r.text))
  }
  assert.equal(seen.size,known.size);assert.equal(seen.size,16)
})
