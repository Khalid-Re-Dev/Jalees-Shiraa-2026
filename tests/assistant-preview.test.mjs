import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { previewReducer, previewResponse, previewPrompts, previewFailurePrompt, previewQuote, previewLimit, previewMaxTurns } from '../src/lib/jalees/assistant-preview.ts'

const send = (id, prompt = previewPrompts[0]) => ({ type:'send', id, prompt })
const complete = (id, attempt = 1) => ({type:'complete', id, attempt, reply:previewResponse(previewPrompts[0],attempt)})

test('preview accepts only known demo replies and preserves the exact synthetic general source', () => {
  const fixture = readFileSync(new URL('./ai-fixtures/river.md',import.meta.url),'utf8')
  assert.equal(fixture.split(/^---\r?$/m).at(-1).trim(),previewQuote)
  for (const prompt of previewPrompts) {
    const result = previewResponse(prompt,1)
    assert.equal(result.kind,'explanation')
    assert.equal(result.source.quote,previewQuote)
  }
  assert.equal(previewResponse('اشرح أي موضوع',1).kind,'insufficient_knowledge')
  assert.equal(previewResponse('اشرح أي موضوع',1).source,undefined)
})
test('preview prevents duplicate pending turns and ignores stale completions after cancellation or retry', () => {
  const first = previewReducer([],send('1'))
  assert.equal(previewReducer(first,send('2')),first)
  const cancelled = previewReducer(first,{type:'cancel'})
  assert.equal(previewReducer(cancelled,complete('1')),cancelled)
  const retry = previewReducer(cancelled,{type:'retry'})
  assert.equal(retry.length,1)
  assert.equal(retry[0].attempt,2)
  assert.equal(previewReducer(retry,complete('1')),retry)
  assert.equal(previewReducer(retry,complete('1',2))[0].status,'accepted')
})
test('preview failure and retry preserve the original message, and reset discards pending state', () => {
  const pending = previewReducer([],send('1',previewFailurePrompt))
  const failed = previewReducer(pending,{type:'complete',id:'1',attempt:1,reply:previewResponse(previewFailurePrompt,1)})
  assert.equal(failed[0].status,'failed')
  const retried = previewReducer(failed,{type:'retry'})
  const accepted = previewReducer(retried,{type:'complete',id:'1',attempt:2,reply:previewResponse(previewFailurePrompt,2)})
  assert.equal(accepted.length,1)
  assert.equal(accepted[0].status,'accepted')
  assert.deepEqual(previewReducer(retried,{type:'reset'}),[])
  assert.deepEqual(previewReducer([],complete('1')),[])
})
test('preview input and conversation limits are enforced by the reducer', () => {
  assert.deepEqual(previewReducer([],send('1','  ')),[])
  assert.deepEqual(previewReducer([],send('1','س'.repeat(previewLimit+1))),[])
  let turns=[]
  for(let i=0;i<previewMaxTurns;i++){
    turns=previewReducer(turns,send(String(i)))
    turns=previewReducer(turns,complete(String(i)))
  }
  assert.equal(turns.length,previewMaxTurns)
  assert.equal(previewReducer(turns,send('overflow')),turns)
})
