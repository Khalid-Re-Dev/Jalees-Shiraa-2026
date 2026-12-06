import test from 'node:test'
import assert from 'node:assert/strict'
import { accessPage,activationPage } from '../server/ai/access-page.ts'
test('operator entrance preserves form contract and distinguishes live from mock',()=>{
  const live=accessPage(false,false,false,true),mock=accessPage(false,true,true)
  assert.match(live,/lang="ar" dir="rtl"/)
  assert.match(live,/action="\/__jalees\/login"/)
  assert.match(live,/name="secret"/);assert.match(live,/name="adult"/)
  assert.doesNotMatch(live,/name="email"|name="password"/)
  assert.match(live,/Groq/);assert.match(mock,/name="email"/);assert.match(mock,/name="password"/)
  assert.match(mock,/لا نص المحادثة/)
  assert.match(accessPage(true,false,false,true),/href="\/__jalees\/live"/)
  assert.match(activationPage('<script>'),/&lt;script&gt;/)
  assert.doesNotMatch(activationPage('<script>'),/<script>/)
})
