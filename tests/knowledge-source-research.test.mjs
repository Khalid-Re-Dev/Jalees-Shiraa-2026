import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { readCuration,auditCuration } from '../server/ai/curation.ts'
const root=fileURLToPath(new URL('../knowledge/',import.meta.url))
test('source research covers registry without promoting candidates or unresolved locators',async()=>{
  const {sources,reviews}=await readCuration(root)
  const report=JSON.parse(await readFile(new URL('../knowledge/evaluation/source-research.json',import.meta.url),'utf8'))
  assert.equal(report.status,'research-only')
  assert.equal(report.schemaVersion,1)
  assert.equal(report.sources.length,sources.size)
  assert.equal(new Set(report.sources.map(x=>x.sourceId)).size,sources.size)
  const locators=new Set()
  for(const r of report.sources){
    const s=sources.get(r.sourceId)
    assert.ok(s)
    assert.equal(r.registeredUrl,s.url)
    assert.equal(s.status,'candidate')
    assert.equal(r.approved,false)
    assert.ok(['text-inspected','bibliography-inspected','search-metadata-only'].includes(r.access))
    assert.ok(r.limits.trim())
    assert.ok(Array.isArray(r.locators))
    assert.equal(new URL(r.editionUrl).protocol,'https:')
    if(r.access!=='text-inspected')assert.equal(r.locators.length,0)
    else assert.ok(r.edition&&r.locators.length)
    if(r.rights==='publisher-public-domain-statement')assert.equal(new URL(r.rightsUrl).protocol,'https:')
    else {assert.equal(r.rights,'pending');assert.equal(r.rightsUrl,null)}
    for(const l of r.locators){
      const key=r.sourceId+'/'+l.id
      assert.ok(!locators.has(key));locators.add(key)
      assert.ok(l.locator.trim()&&l.finding.trim())
      assert.equal(new URL(l.url).protocol,'https:')
    }
  }
  const result=await auditCuration(root)
  assert.equal(reviews.size,0);assert.equal(result.approved,0);assert.equal(result.index,null)
})
