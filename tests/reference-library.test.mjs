import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { referenceLibrary,mentorReference,bayanReading } from '../src/lib/jalees/reference-library.ts'

test('reading references cover all existing candidate source IDs without granting approval',()=>{
  const registry=JSON.parse(readFileSync(new URL('../knowledge/sources.json',import.meta.url),'utf8'))
  assert.deepEqual(referenceLibrary.map(x=>x.id).sort(),registry.sources.map(x=>x.id).sort())
  for(const ref of referenceLibrary){
    assert.equal(new URL(ref.url).protocol,'https:')
    assert.ok(ref.author&&ref.edition&&ref.provider&&ref.topic)
    assert.ok(['digital','catalog'].includes(ref.access))
    assert.equal(Object.hasOwn(ref,'approved'),false)
    if(ref.reading)assert.equal(new URL(ref.reading.url).protocol,'https:')
  }
  for(const id of ['al-jurjani','al-jahiz','ibn-tabataba'])assert.equal(mentorReference(id)?.mentor,id)
  const manifest=JSON.parse(readFileSync(new URL('../knowledge/review-manifest.json',import.meta.url),'utf8'))
  assert.equal(manifest.entries.length,0)
})
test('source reading activity is bounded, links the actual section and has a single valid choice',()=>{
  assert.equal(bayanReading.url,referenceLibrary.find(x=>x.id==='al-bayan').reading.url)
  assert.ok(bayanReading.quote.split(/\s+/).length<=25)
  assert.equal(bayanReading.correct,0)
  assert.equal(new Set(bayanReading.options).size,3)
})
