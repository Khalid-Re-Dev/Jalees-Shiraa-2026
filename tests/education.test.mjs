import test from 'node:test'
import assert from 'node:assert/strict'
import { guidedDemo, normalize, customStages } from '../src/lib/jalees/education.ts'

const text = 'عَلى قَدْرِ أَهْلِ العَزْمِ تَأْتي العَزائِمُ'
test('normalizes Arabic diacritics, hamza, punctuation, and whitespace', () => {
  assert.equal(normalize('  أَهْلُ،  العَزْمِ! '), 'اهل العزم')
})
test('short answers get a follow-up, not a verdict of incorrectness', () => {
  const result = guidedDemo.evaluate({ response: 'همة عالية', evidence: 'العزم', help: 0 }, text)
  assert.equal(result.ready, false)
  assert.match(result.feedback, /بداية/)
})
test('expanded answers still need a real textual witness', () => {
  assert.equal(
    guidedDemo.evaluate(
      {
        response: 'أرى أن الهمة تؤثر في قدرة الإنسان على مواجهة الصعوبات',
        evidence: 'البحر الجميل',
        help: 0,
      },
      text,
    ).ready,
    false,
  )
})
test('real evidence is recognized despite diacritics', () => {
  const result = guidedDemo.evaluate(
    {
      response: 'أرى أن الهمة تؤثر في قدرة الإنسان على مواجهة الصعوبات',
      evidence: 'أهل العزم',
      help: 0,
    },
    text,
  )
  assert.equal(result.ready, true)
  assert.match(result.feedback, /ليس حكمًا/)
})
test('empty evidence is not accepted', () => {
  assert.equal(
    guidedDemo.evaluate(
      { response: 'هذه قراءة شخصية للنص وأريد أن أختبرها بالأدلة', evidence: '', help: 0 },
      text,
    ).ready,
    false,
  )
})
test('custom text pathway has exactly four progressively supported stages', () => {
  assert.equal(customStages.length, 4)
  for (const stage of customStages)
    for (const key of ['question', 'hint', 'strongHint', 'explanation'])
      assert.ok(stage[key].length > 15)
})
