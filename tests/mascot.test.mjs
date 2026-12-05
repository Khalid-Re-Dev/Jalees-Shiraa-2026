import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mascotFor, mascotExpressions } from '../src/lib/jalees/mascot-state.ts'

test('mascot uses application events, not learner emotions or model text', () => {
  const cases = {ready:'idle',sending:'thinking',clarification:'curious',accepted:'happy',hint:'calm',feedback:'calm',insufficient_knowledge:'idle',out_of_scope:'idle',provider_error:'concerned',cancelled:'idle',rest:'calm'}
  for (const [event, expected] of Object.entries(cases)) {
    assert.equal(mascotFor(event), expected)
    assert.ok(mascotExpressions.includes(expected))
    assert.notEqual(expected, 'serious')
  }
})
